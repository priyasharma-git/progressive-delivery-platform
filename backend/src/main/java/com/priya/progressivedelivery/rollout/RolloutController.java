package com.priya.progressivedelivery.rollout;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/applications/{applicationId}/rollout")
public class RolloutController {
    private final RolloutService service;

    public RolloutController(RolloutService service) {
        this.service = service;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public RolloutResponse create(@PathVariable UUID applicationId,
                                  @Valid @RequestBody CreateRolloutRequest request) {
        return service.create(applicationId, request);
    }

    @PutMapping
    public RolloutResponse update(@PathVariable UUID applicationId,
                                  @Valid @RequestBody CreateRolloutRequest request) {
        return service.update(applicationId, request);
    }

    @GetMapping
    public RolloutResponse get(@PathVariable UUID applicationId) {
        return service.get(applicationId);
    }

    @GetMapping("/history")
    public java.util.List<RolloutHistoryResponse> history(@PathVariable UUID applicationId) {
        return service.history(applicationId);
    }

    @GetMapping("/configuration")
    public RolloutConfigurationResponse configuration(@PathVariable UUID applicationId) {
        return service.configuration(applicationId);
    }

    @PostMapping("/pause")
    public RolloutResponse pause(@PathVariable UUID applicationId) {
        return service.pause(applicationId);
    }

    @PostMapping("/resume")
    public RolloutResponse resume(@PathVariable UUID applicationId) {
        return service.resume(applicationId);
    }

    @PostMapping("/promote")
    public RolloutResponse promote(@PathVariable UUID applicationId) {
        return service.promote(applicationId);
    }

    @PostMapping("/promote/full")
    public RolloutResponse promoteFull(@PathVariable UUID applicationId) {
        return service.promoteFull(applicationId);
    }

    @PostMapping("/abort")
    public RolloutResponse abort(@PathVariable UUID applicationId) {
        return service.abort(applicationId);
    }

    @PostMapping("/retry")
    public RolloutResponse retry(@PathVariable UUID applicationId) {
        return service.retry(applicationId);
    }
}
