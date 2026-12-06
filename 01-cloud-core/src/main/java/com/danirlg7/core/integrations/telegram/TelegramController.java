package com.danirlg7.core.integrations.telegram;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class TelegramController {

    public record TestTelegramRequest(
            @Size(max = 1000) String message
    ) {
    }

    private final TelegramNotificationService notificationService;

    public TelegramController(TelegramNotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @GetMapping("/api/integrations/telegram/status")
    public TelegramNotificationService.TelegramStatusSnapshot status() {
        return notificationService.statusSnapshot();
    }

    @PostMapping("/api/integrations/telegram/test")
    public ResponseEntity<TelegramNotificationService.TestSendResult> sendTest(
            @RequestBody(required = false) @Valid TestTelegramRequest request
    ) {
        String customMsg = request == null ? null : request.message();
        TelegramNotificationService.TestSendResult result = notificationService.sendTestNotification(customMsg);
        if (!result.configured()) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(result);
        }
        if (!result.sent()) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(result);
        }
        return ResponseEntity.ok(result);
    }
}
