package com.danirlg7.core.api;

import com.danirlg7.core.ai.AiProperties;
import com.danirlg7.core.node.LocalTaskQueue;
import com.danirlg7.core.node.LocalTaskQueueRepository;
import com.danirlg7.core.node.LocalWorkerActionClient;
import com.danirlg7.core.node.ProjectReportRepository;
import com.danirlg7.core.node.TaskStatus;
import com.danirlg7.core.node.WorkerOperationException;
import com.danirlg7.core.security.SecurityProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class WorkerAutonomyAndInternalRequeueIntegrationTest {

    private static final String TEST_PASSWORD = "WorkerAutonomyPassword#2026!";
    private static final String TEST_PASSWORD_HASH = new BCryptPasswordEncoder().encode(TEST_PASSWORD);
    private static final String WORKER_KEY = "test-worker-api-key-0123456789abcdef";

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("app.security.admin-user", () -> "daniel");
        registry.add("app.security.admin-password-hash", () -> TEST_PASSWORD_HASH);
        registry.add("app.security.worker-api-key", () -> WORKER_KEY);
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private LocalTaskQueueRepository taskQueueRepo;

    @Autowired
    private ProjectReportRepository projectReportRepo;

    @MockitoBean
    private LocalWorkerActionClient workerActionClient;

    @BeforeEach
    void cleanup() {
        taskQueueRepo.deleteAll();
        projectReportRepo.deleteAll();
    }

    @Test
    void shouldRequeueRunningTaskOnGamingAndPersistResultJsonPlusProjectReportOnDone() throws Exception {
        LocalTaskQueue runningTask = taskQueueRepo.save(new LocalTaskQueue(
                "CODE_FACTORY",
                Map.of("project_name", "sentinel-py", "prompt", "Criar sentinel CLI"),
                TaskStatus.RUNNING,
                Instant.now()
        ));

        mockMvc.perform(post("/api/internal/tasks/" + runningTask.getId() + "/requeue")
                        .header("X-API-Key", WORKER_KEY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"));

        LocalTaskQueue requeued = taskQueueRepo.findById(runningTask.getId()).orElseThrow();
        assertThat(requeued.getStatus()).isEqualTo(TaskStatus.PENDING);

        // Nao pode requeue se ja estiver PENDING
        mockMvc.perform(post("/api/internal/tasks/" + runningTask.getId() + "/requeue")
                        .header("X-API-Key", WORKER_KEY))
                .andExpect(status().isBadRequest());

        // Simula claim -> RUNNING -> DONE com payload rico de CODE_FACTORY
        mockMvc.perform(get("/api/internal/tasks/next")
                        .header("X-API-Key", WORKER_KEY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(runningTask.getId()));

        mockMvc.perform(post("/api/internal/tasks/" + runningTask.getId() + "/done")
                        .header("X-API-Key", WORKER_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "status": "DONE",
                                  "result": {
                                    "project_name": "sentinel-py",
                                    "architecture_summary": "CLI Python assincrono com watchdog e logs JSON",
                                    "future_improvements": "Publicar wheel interna"
                                  }
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DONE"));

        LocalTaskQueue completed = taskQueueRepo.findById(runningTask.getId()).orElseThrow();
        assertThat(completed.getResultJson()).containsEntry("project_name", "sentinel-py");

        String token = loginJwt();
        mockMvc.perform(get("/api/projects/reports")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].projectName").value("sentinel-py"))
                .andExpect(jsonPath("$[0].architectureSummary").value("CLI Python assincrono com watchdog e logs JSON"));
    }

    @Test
    void shouldExposeWorkerFilesShortcutsTasksEndpointsAndMap403FromAllowlist() throws Exception {
        String token = loginJwt();

        when(workerActionClient.listFiles("C:\\Docs", 50))
                .thenReturn(new LocalWorkerActionClient.WorkerFileListResult(
                        "C:\\Docs",
                        List.of(new LocalWorkerActionClient.WorkerFileEntry("nota.md", "C:\\Docs\\nota.md", false, 512L, "2026-12-10T12:00:00Z", ".md")),
                        false,
                        "IDLE"
                ));

        mockMvc.perform(post("/api/worker/files/list")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"path\":\"C:\\\\Docs\",\"maxEntries\":50}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.entries[0].name").value("nota.md"));

        when(workerActionClient.readFile("C:\\Windows\\win.ini", null))
                .thenThrow(new WorkerOperationException(403, "Acesso negado: caminho fora de WORKER_ALLOWED_ROOTS"));

        mockMvc.perform(post("/api/worker/files/read")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"path\":\"C:\\\\Windows\\\\win.ini\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(jsonPath("$.error").value("Acesso negado: caminho fora de WORKER_ALLOWED_ROOTS"));

        mockMvc.perform(post("/api/worker/tasks")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"taskType\":\"FILE_JANITOR\",\"payload\":{\"target_dir\":\"C:\\\\Docs\"}}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.taskType").value("FILE_JANITOR"))
                .andExpect(jsonPath("$.status").value("PENDING"));

        mockMvc.perform(get("/api/worker/tasks")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].taskType").value("FILE_JANITOR"));
    }

    @Test
    void shouldSendApiKeyAndMap403And503InRealWorkerActionClient() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://worker.local");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        AiProperties aiProps = new AiProperties();
        aiProps.setLocalWorkerUrl("http://worker.local");
        SecurityProperties secProps = new SecurityProperties();
        secProps.setWorkerApiKey(WORKER_KEY);

        LocalWorkerActionClient realClient = new LocalWorkerActionClient(aiProps, secProps, builder.build(), objectMapper);

        server.expect(requestTo("http://worker.local/files/list"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-API-Key", WORKER_KEY))
                .andRespond(withSuccess("""
                        {"path":"C:/Docs","entries":[],"truncated":false,"state":"IDLE"}
                        """, MediaType.APPLICATION_JSON));

        server.expect(requestTo("http://worker.local/files/read"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withStatus(HttpStatus.FORBIDDEN).contentType(MediaType.APPLICATION_JSON).body("{\"detail\":\"Outside WORKER_ALLOWED_ROOTS\"}"));

        server.expect(requestTo("http://worker.local/shortcuts/run"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE).contentType(MediaType.APPLICATION_JSON).body("{\"detail\":\"GAMING active\"}"));

        var ok = realClient.listFiles("C:/Docs", 20);
        assertThat(ok.state()).isEqualTo("IDLE");

        assertThatThrownBy(() -> realClient.readFile("C:/Windows/System32/drivers/etc/hosts", 1024))
                .isInstanceOf(WorkerOperationException.class)
                .satisfies(e -> assertThat(((WorkerOperationException) e).getHttpStatus()).isEqualTo(403));

        assertThatThrownBy(() -> realClient.runShortcut("OPEN_ALLOWED_DIR", "C:/Docs"))
                .isInstanceOf(WorkerOperationException.class)
                .satisfies(e -> assertThat(((WorkerOperationException) e).getHttpStatus()).isEqualTo(503));

        server.verify();
    }

    private String loginJwt() throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "daniel",
                                "password", TEST_PASSWORD
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("token").asText();
    }
}
