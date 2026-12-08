package com.plastyfreddy.icons.businessline;

import com.plastyfreddy.icons.businessline.dto.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/business-lines")
@RequiredArgsConstructor
@Tag(name = "Líneas de Negocio")
public class BusinessLineController {

    private final BusinessLineService businessLineService;

    @GetMapping
    @PreAuthorize("hasAuthority('BUSINESS_LINES_VIEW')")
    @Operation(summary = "Listar líneas de negocio activas")
    public ResponseEntity<List<BusinessLineResponse>> list() {
        return ResponseEntity.ok(businessLineService.list());
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('BUSINESS_LINES_VIEW')")
    @Operation(summary = "Obtener una línea de negocio por ID")
    public ResponseEntity<BusinessLineResponse> getById(@PathVariable Long id) {
        return ResponseEntity.ok(businessLineService.getById(id));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('BUSINESS_LINES_CREATE')")
    @Operation(summary = "Crear una línea de negocio")
    public ResponseEntity<BusinessLineResponse> create(@Valid @RequestBody CreateBusinessLineRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(businessLineService.create(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('BUSINESS_LINES_EDIT')")
    @Operation(summary = "Actualizar una línea de negocio")
    public ResponseEntity<BusinessLineResponse> update(
            @PathVariable Long id,
            @Valid @RequestBody UpdateBusinessLineRequest request) {
        return ResponseEntity.ok(businessLineService.update(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('BUSINESS_LINES_DELETE')")
    @Operation(summary = "Eliminar una línea de negocio (soft delete)")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        businessLineService.delete(id);
        return ResponseEntity.noContent().build();
    }
}
