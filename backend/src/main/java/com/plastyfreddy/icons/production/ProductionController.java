package com.plastyfreddy.icons.production;

import com.plastyfreddy.icons.production.dto.*;
import com.plastyfreddy.icons.shared.web.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/production")
@RequiredArgsConstructor
@Tag(name = "Producción (por línea de negocio)")
public class ProductionController {

    private final ProductionService productionService;

    @GetMapping("/materials")
    @PreAuthorize("hasAuthority('INVENTORY_VIEW')")
    @Operation(summary = "Listar materiales de la línea de negocio activa")
    public ResponseEntity<List<MaterialResponse>> listMaterials() {
        return ResponseEntity.ok(productionService.listMaterials());
    }

    @PostMapping("/materials")
    @PreAuthorize("hasAuthority('INVENTORY_ADJUST')")
    @Operation(summary = "Crear un material de producción")
    public ResponseEntity<MaterialResponse> createMaterial(@Valid @RequestBody CreateMaterialRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(productionService.createMaterial(request));
    }

    @PutMapping("/materials/{id}")
    @PreAuthorize("hasAuthority('INVENTORY_ADJUST')")
    @Operation(summary = "Actualizar un material de producción")
    public ResponseEntity<MaterialResponse> updateMaterial(
            @PathVariable Long id, @Valid @RequestBody UpdateMaterialRequest request) {
        return ResponseEntity.ok(productionService.updateMaterial(id, request));
    }

    @DeleteMapping("/materials/{id}")
    @PreAuthorize("hasAuthority('INVENTORY_ADJUST')")
    @Operation(summary = "Archivar un material (bloqueado si está en una receta)")
    public ResponseEntity<Void> deleteMaterial(@PathVariable Long id) {
        productionService.deleteMaterial(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/materials/{id}/purchase")
    @PreAuthorize("hasAuthority('INVENTORY_ADJUST')")
    @Operation(summary = "Comprar materiales en paquetes (convierte a unidades base)")
    public ResponseEntity<MaterialResponse> purchaseMaterial(
            @PathVariable Long id, @Valid @RequestBody PurchaseMaterialRequest request) {
        return ResponseEntity.ok(productionService.purchaseMaterial(id, request));
    }

    @PostMapping("/materials/{id}/adjust")
    @PreAuthorize("hasAuthority('INVENTORY_ADJUST')")
    @Operation(summary = "Ajustar stock de material con motivo obligatorio")
    public ResponseEntity<MaterialResponse> adjustMaterial(
            @PathVariable Long id, @Valid @RequestBody AdjustMaterialRequest request) {
        return ResponseEntity.ok(productionService.adjustMaterial(id, request));
    }

    @GetMapping("/materials/{id}/movements")
    @PreAuthorize("hasAuthority('INVENTORY_VIEW')")
    @Operation(summary = "Kardex de un material de producción")
    public ResponseEntity<PageResponse<MaterialMovementResponse>> materialMovements(
            @PathVariable Long id, @PageableDefault(size = 20) Pageable pageable) {
        return ResponseEntity.ok(productionService.materialMovements(id, pageable));
    }

    @GetMapping("/products")
    @PreAuthorize("hasAuthority('INVENTORY_VIEW')")
    @Operation(summary = "Productos vendibles disponibles para producir en la línea activa")
    public ResponseEntity<List<ProductOptionResponse>> listProductOptions() {
        return ResponseEntity.ok(productionService.listProductOptions());
    }

    @GetMapping("/products/{id}/recipe")
    @PreAuthorize("hasAuthority('INVENTORY_VIEW')")
    @Operation(summary = "Obtener receta y meta diaria de un producto")
    public ResponseEntity<RecipeResponse> getRecipe(@PathVariable Long id) {
        return ResponseEntity.ok(productionService.getRecipe(id));
    }

    @PutMapping("/products/{id}/recipe")
    @PreAuthorize("hasAuthority('INVENTORY_ADJUST')")
    @Operation(summary = "Reemplazar receta y meta diaria de un producto (atómico)")
    public ResponseEntity<RecipeResponse> saveRecipe(
            @PathVariable Long id, @Valid @RequestBody SaveRecipeRequest request) {
        return ResponseEntity.ok(productionService.saveRecipe(id, request));
    }

    @PostMapping("/runs")
    @PreAuthorize("hasAuthority('INVENTORY_ADJUST')")
    @Operation(summary = "Registrar producción (descuenta materiales de la receta)")
    public ResponseEntity<ProductionRunResponse> createRun(@Valid @RequestBody CreateProductionRunRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(productionService.createRun(request));
    }

    @GetMapping("/runs")
    @PreAuthorize("hasAuthority('INVENTORY_VIEW')")
    @Operation(summary = "Historial de producciones de la línea activa")
    public ResponseEntity<PageResponse<ProductionRunResponse>> listRuns(
            @PageableDefault(size = 20) Pageable pageable) {
        return ResponseEntity.ok(productionService.listRuns(pageable));
    }

    @GetMapping("/runs/{id}")
    @PreAuthorize("hasAuthority('INVENTORY_VIEW')")
    @Operation(summary = "Detalle de una producción con materiales consumidos")
    public ResponseEntity<ProductionRunResponse> getRun(@PathVariable Long id) {
        return ResponseEntity.ok(productionService.getRun(id));
    }

    @PostMapping("/runs/{id}/cancel")
    @PreAuthorize("hasAuthority('INVENTORY_ADJUST')")
    @Operation(summary = "Anular producción (restituye materiales según snapshot)")
    public ResponseEntity<ProductionRunResponse> cancelRun(@PathVariable Long id) {
        return ResponseEntity.ok(productionService.cancelRun(id));
    }
}
