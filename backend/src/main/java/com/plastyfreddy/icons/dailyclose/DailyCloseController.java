package com.plastyfreddy.icons.dailyclose;

import com.plastyfreddy.icons.dailyclose.dto.CreateDailyCloseRequest;
import com.plastyfreddy.icons.dailyclose.dto.DailyCloseResponse;
import com.plastyfreddy.icons.shared.web.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.Map;

@RestController
@RequestMapping("/daily-closes")
@RequiredArgsConstructor
@Tag(name = "Cierre Diario")
public class DailyCloseController {

    private final DailyCloseService service;

    @PostMapping
    @PreAuthorize("hasAuthority('RECONCILIATION_VIEW')")
    @Operation(summary = "Registrar cierre de caja")
    public ResponseEntity<DailyCloseResponse> create(@Valid @RequestBody CreateDailyCloseRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(request));
    }

    @GetMapping
    @PreAuthorize("hasAuthority('RECONCILIATION_VIEW')")
    @Operation(summary = "Listar cierres de caja")
    public ResponseEntity<PageResponse<DailyCloseResponse>> list(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @PageableDefault(size = 20) Pageable pageable) {
        return ResponseEntity.ok(PageResponse.from(service.list(from, to, pageable)));
    }

    @GetMapping("/exists")
    @PreAuthorize("hasAuthority('RECONCILIATION_VIEW')")
    @Operation(summary = "Verificar si existe cierre para una fecha")
    public ResponseEntity<Map<String, Boolean>> existsByDate(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ResponseEntity.ok(Map.of("closed", service.existsByDate(date)));
    }
}
