package com.danirlg7.core.api;

import com.danirlg7.core.finops.ResourceQuotaGovernor;
import com.danirlg7.core.node.LocalTaskQueue;
import com.danirlg7.core.node.LocalTaskQueueRepository;
import com.danirlg7.core.node.NodeHeartbeat;
import com.danirlg7.core.node.NodeHeartbeatRepository;
import com.danirlg7.core.node.TaskStatus;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Instant;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class InternalControllerIntegrationTest {

    private static final String TEST_API_KEY = "test-worker-api-key-0123456789abcdef";
    private static final String TEST_PASSWORD = "InternalTestPassword#2026!";
    private static final String TEST_PASSWORD_HASH = new BCryptPasswordEncoder().encode(TEST_PASSWORD);

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("app.security.admin-user", () -> "daniel");
        registry.add("app.security.admin-password-hash", () -> TEST_PASSWORD_HASH);
        registry.add("app.security.worker-api-key", () -> TEST_API_KEY);
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private NodeHeartbeatRepository heartbeatRepo;

    @Autowired
    private LocalTaskQueueRepository taskQueueRepo;

    @Autowired
    private ResourceQuotaGovernor governor;

    @BeforeEach
    void cleanDb() {
        taskQueueRepo.deleteAll();
        heartbeatRepo.deleteAll();
    }

    @Test
    void internalRoutesRejectMissingApiKeyAndJwt() throws Exception {
        String token = authenticateAndGetToken();

        mockMvc.perform(post("/api/internal/heartbeat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"node":"pc-cuiaba","state":"IDLE"}
                                """))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/internal/tasks/next")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/internal/tasks/1/done")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"status":"DONE"}
                                """))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void heartbeatPersistsStateAndUpdatesLocalOnlineAvailability() throws Exception {
        mockMvc.perform(post("/api/internal/heartbeat")
                        .header("X-API-Key", TEST_API_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"node":"pc-cuiaba","state":"idle"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true))
                .andExpect(jsonPath("$.node").value("pc-cuiaba"))
                .andExpect(jsonPath("$.state").value("IDLE"));

        NodeHeartbeat hb = heartbeatRepo.findById("pc-cuiaba").orElseThrow();
        assertThat(hb.getState()).isEqualTo("IDLE");
        assertThat(governor.isLocalNodeOnline()).isTrue();

        mockMvc.perform(post("/api/internal/heartbeat")
                        .header("X-API-Key", TEST_API_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"node":"pc-cuiaba","state":"GAMING"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("GAMING"));

        assertThat(governor.isLocalNodeOnline()).isFalse();

        mockMvc.perform(post("/api/internal/heartbeat")
                        .header("X-API-Key", TEST_API_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"node":"pc-cuiaba","state":"INVALID_STATE"}
                                """))
                .andExpect(status().isBadRequest());
    }

    @Test
    void taskQueueLifecycleNextClaimAndDone() throws Exception {
        // Fila vazia -> 204
        mockMvc.perform(get("/api/internal/tasks/next")
                        .header("X-API-Key", TEST_API_KEY))
                .andExpect(status().isNoContent());

        LocalTaskQueue saved = taskQueueRepo.save(new LocalTaskQueue(
                "FILE_JANITOR",
                Map.of("target", "C:\\Temp", "dry_run", true),
                TaskStatus.PENDING,
                Instant.now()
        ));

        // Claim da tarefa -> 200 com snake_case task_type
        mockMvc.perform(get("/api/internal/tasks/next")
                        .header("X-API-Key", TEST_API_KEY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(saved.getId()))
                .andExpect(jsonPath("$.task_type").value("FILE_JANITOR"))
                .andExpect(jsonPath("$.payload.dry_run").value(true));

        LocalTaskQueue running = taskQueueRepo.findById(saved.getId()).orElseThrow();
        assertThat(running.getStatus()).isEqualTo(TaskStatus.RUNNING);
        assertThat(running.getCompletedAt()).isNull();

        // Proximo poll sem outra PENDING -> 204
        mockMvc.perform(get("/api/internal/tasks/next")
                        .header("X-API-Key", TEST_API_KEY))
                .andExpect(status().isNoContent());

        // Finaliza como DONE -> 200 e grava completed_at
        mockMvc.perform(post("/api/internal/tasks/" + saved.getId() + "/done")
                        .header("X-API-Key", TEST_API_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"status":"DONE","result":"ok"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(saved.getId()))
                .andExpect(jsonPath("$.status").value("DONE"))
                .andExpect(jsonPath("$.completedAt").isNotEmpty());

        LocalTaskQueue done = taskQueueRepo.findById(saved.getId()).orElseThrow();
        assertThat(done.getStatus()).isEqualTo(TaskStatus.DONE);
        assertThat(done.getCompletedAt()).isNotNull();

        // Nao permite concluir novamente tarefa ja DONE -> 404 uniforme
        mockMvc.perform(post("/api/internal/tasks/" + saved.getId() + "/done")
                        .header("X-API-Key", TEST_API_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"status":"FAILED","result":"duplicado"}
                                """))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));

        // Nao permite concluir tarefa que ainda esteja PENDING -> 404 uniforme
        LocalTaskQueue pending = taskQueueRepo.save(new LocalTaskQueue(
                "CODE_FACTORY",
                Map.of("goal", "teste"),
                TaskStatus.PENDING,
                Instant.now()
        ));
        mockMvc.perform(post("/api/internal/tasks/" + pending.getId() + "/done")
                        .header("X-API-Key", TEST_API_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"status":"DONE","result":"pulou claim"}
                                """))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));

        // Status invalido -> 400
        mockMvc.perform(post("/api/internal/tasks/" + saved.getId() + "/done")
                        .header("X-API-Key", TEST_API_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"status":"PENDING"}
                                """))
                .andExpect(status().isBadRequest());

        // ID inexistente -> 404 uniforme
        mockMvc.perform(post("/api/internal/tasks/999999/done")
                        .header("X-API-Key", TEST_API_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"status":"FAILED","result":"nao achou"}
                                """))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.error").value("Not Found"));
    }

    private String authenticateAndGetToken() throws Exception {
        String loginBody = objectMapper.writeValueAsString(
                Map.of("username", "daniel", "password", TEST_PASSWORD)
        );
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginBody))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode json = objectMapper.readTree(result.getResponse().getContentAsString());
        return json.get("token").asText();
    }
}
