package com.plastyfreddy.icons.production;

import com.plastyfreddy.icons.audit.AuditService;
import com.plastyfreddy.icons.auth.domain.User;
import com.plastyfreddy.icons.auth.domain.UserRepository;
import com.plastyfreddy.icons.businessline.domain.BusinessLine;
import com.plastyfreddy.icons.businessline.domain.BusinessLineRepository;
import com.plastyfreddy.icons.catalog.StockService;
import com.plastyfreddy.icons.catalog.domain.*;
import com.plastyfreddy.icons.production.domain.*;
import com.plastyfreddy.icons.production.dto.*;
import com.plastyfreddy.icons.sequence.SequenceService;
import com.plastyfreddy.icons.shared.businessline.BusinessLineContext;
import com.plastyfreddy.icons.shared.exception.BusinessException;
import com.plastyfreddy.icons.shared.security.CurrentUser;
import com.plastyfreddy.icons.shared.tenant.TenantContext;
import com.plastyfreddy.icons.shared.web.PageResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class ProductionService {

    private final BusinessLineRepository businessLineRepository;
    private final UserRepository userRepository;
    private final ProductRepository productRepository;
    private final ProductStockRepository productStockRepository;
    private final StockService stockService;
    private final SequenceService sequenceService;
    private final AuditService auditService;

    private final ProdMaterialRepository materialRepository;
    private final ProdMaterialMovementRepository movementRepository;
    private final ProdRecipeRepository recipeRepository;
    private final ProdProductSettingsRepository settingsRepository;
    private final ProdRunRepository runRepository;
    private final ProdRunItemRepository runItemRepository;
    private final ProdRunConsumptionRepository consumptionRepository;

    // ------------------------------------------------------------------ guard

    private Long requireEnabledBusinessLine() {
        Long tenantId = TenantContext.require();
        Long blId = BusinessLineContext.get();
        if (blId == null) {
            throw BusinessException.forbidden(
                "El módulo de producción solo está disponible dentro de una línea de negocio habilitada");
        }
        BusinessLine bl = businessLineRepository.findByIdAndTenantIdAndDeletedAtIsNull(blId, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Línea de negocio", blId));
        if (!bl.isProductionEnabled()) {
            throw BusinessException.forbidden("La producción no está habilitada para esta línea de negocio");
        }
        return blId;
    }

    // -------------------------------------------------------------- materials

    @Transactional(readOnly = true)
    public List<MaterialResponse> listMaterials() {
        Long tenantId = TenantContext.require();
        Long blId = requireEnabledBusinessLine();
        Set<Long> inUse = recipeRepository.findByTenantIdAndBusinessLineId(tenantId, blId).stream()
            .map(ProdRecipe::getMaterialId)
            .collect(Collectors.toSet());
        return materialRepository
            .findByTenantIdAndBusinessLineIdAndDeletedAtIsNullOrderByReferenceAsc(tenantId, blId)
            .stream()
            .map(m -> toResponse(m, inUse.contains(m.getId())))
            .toList();
    }

    @Transactional
    public MaterialResponse createMaterial(CreateMaterialRequest request) {
        Long tenantId = TenantContext.require();
        Long blId = requireEnabledBusinessLine();
        String reference = request.reference().trim();
        if (materialRepository.existsByTenantIdAndBusinessLineIdAndReferenceAndDeletedAtIsNull(
                tenantId, blId, reference)) {
            throw BusinessException.conflict("Ya existe un material con esa referencia en la línea de negocio");
        }

        int initialStock = request.initialStock() != null ? request.initialStock() : 0;
        ProdMaterial material = materialRepository.save(ProdMaterial.builder()
            .businessLineId(blId)
            .code("MAT-" + String.format("%04d",
                materialRepository.findMaxCodeNumber(tenantId, blId) + 1))
            .reference(reference)
            .unit(request.unit() != null && !request.unit().isBlank() ? request.unit().trim() : "Und")
            .purchasePackSize(request.purchasePackSize() != null ? request.purchasePackSize() : 1)
            .stock(initialStock)
            .minStock(request.minStock() != null ? request.minStock() : 0)
            .minPurchase(request.minPurchase() != null ? request.minPurchase() : 1)
            .purchasePrice(request.purchasePrice() != null ? request.purchasePrice() : BigDecimal.ZERO)
            .build());

        if (initialStock > 0) {
            saveMovement(tenantId, blId, material, ProdMovementType.PURCHASE_IN, initialStock,
                "Stock inicial del material", "MATERIAL_CREATE", material.getId());
        }
        auditService.log("CREATE", "PRODUCTION", "ProdMaterial", material.getId(),
            "Material creado: " + material.getReference(), null);
        return toResponse(material, false);
    }

    @Transactional
    public MaterialResponse updateMaterial(Long id, UpdateMaterialRequest request) {
        Long tenantId = TenantContext.require();
        Long blId = requireEnabledBusinessLine();
        ProdMaterial material = findMaterial(id, tenantId, blId, true);

        String reference = request.reference().trim();
        if (!reference.equals(material.getReference()) &&
                materialRepository.existsByTenantIdAndBusinessLineIdAndReferenceAndDeletedAtIsNull(
                    tenantId, blId, reference)) {
            throw BusinessException.conflict("Ya existe un material con esa referencia en la línea de negocio");
        }

        material.setReference(reference);
        if (request.unit() != null && !request.unit().isBlank()) material.setUnit(request.unit().trim());
        if (request.purchasePackSize() != null) material.setPurchasePackSize(request.purchasePackSize());
        if (request.minStock() != null) material.setMinStock(request.minStock());
        if (request.minPurchase() != null) material.setMinPurchase(request.minPurchase());
        if (request.purchasePrice() != null) material.setPurchasePrice(request.purchasePrice());
        material = materialRepository.save(material);

        auditService.log("UPDATE", "PRODUCTION", "ProdMaterial", id,
            "Material actualizado: " + material.getReference(), null);
        return toResponse(material, recipeRepository.existsByTenantIdAndBusinessLineIdAndMaterialId(tenantId, blId, id));
    }

    @Transactional
    public void deleteMaterial(Long id) {
        Long tenantId = TenantContext.require();
        Long blId = requireEnabledBusinessLine();
        ProdMaterial material = findMaterial(id, tenantId, blId, true);
        if (recipeRepository.existsByTenantIdAndBusinessLineIdAndMaterialId(tenantId, blId, id)) {
            throw BusinessException.conflict(
                "El material '%s' está usado en una receta y no puede eliminarse".formatted(material.getReference()));
        }
        material.softDelete();
        materialRepository.save(material);
        auditService.log("DELETE", "PRODUCTION", "ProdMaterial", id,
            "Material archivado: " + material.getReference(), null);
    }

    @Transactional
    public MaterialResponse purchaseMaterial(Long id, PurchaseMaterialRequest request) {
        Long tenantId = TenantContext.require();
        Long blId = requireEnabledBusinessLine();
        ProdMaterial material = lockMaterials(tenantId, blId, List.of(id)).stream().findFirst()
            .orElseThrow(() -> BusinessException.notFound("Material", id));

        int baseQuantity = Math.multiplyExact(request.packs(), material.getPurchasePackSize());
        material.setStock(material.getStock() + baseQuantity);
        if (request.packPrice() != null && material.getPurchasePackSize() > 0) {
            material.setPurchasePrice(request.packPrice()
                .divide(BigDecimal.valueOf(material.getPurchasePackSize()), 2, RoundingMode.HALF_UP));
        }
        material = materialRepository.save(material);
        saveMovement(tenantId, blId, material, ProdMovementType.PURCHASE_IN, baseQuantity,
            "Compra de " + request.packs() + " paquete(s)", "PURCHASE", id);
        return toResponse(material, recipeRepository.existsByTenantIdAndBusinessLineIdAndMaterialId(tenantId, blId, id));
    }

    @Transactional
    public MaterialResponse adjustMaterial(Long id, AdjustMaterialRequest request) {
        Long tenantId = TenantContext.require();
        Long blId = requireEnabledBusinessLine();
        ProdMaterial material = lockMaterials(tenantId, blId, List.of(id)).stream().findFirst()
            .orElseThrow(() -> BusinessException.notFound("Material", id));

        int delta = request.quantity();
        if (delta == 0) {
            throw new BusinessException("La cantidad del ajuste debe ser distinta de cero");
        }
        if (delta < 0 && material.getStock() < -delta) {
            throw BusinessException.conflict("Stock insuficiente para %s (disponible: %d, solicitado: %d)"
                .formatted(material.getReference(), material.getStock(), -delta));
        }
        material.setStock(material.getStock() + delta);
        material = materialRepository.save(material);
        saveMovement(tenantId, blId, material,
            delta > 0 ? ProdMovementType.ADJUSTMENT_IN : ProdMovementType.ADJUSTMENT_OUT,
            delta, request.reason().trim(), "ADJUSTMENT", id);
        auditService.log("ADJUST", "PRODUCTION", "ProdMaterial", id,
            "Ajuste de material %s: %+d (%s)".formatted(material.getReference(), delta, request.reason().trim()), null);
        return toResponse(material, recipeRepository.existsByTenantIdAndBusinessLineIdAndMaterialId(tenantId, blId, id));
    }

    @Transactional(readOnly = true)
    public PageResponse<MaterialMovementResponse> materialMovements(Long id, Pageable pageable) {
        Long tenantId = TenantContext.require();
        Long blId = requireEnabledBusinessLine();
        findMaterial(id, tenantId, blId, false);
        return PageResponse.from(
            movementRepository
                .findByTenantIdAndBusinessLineIdAndMaterialIdOrderByCreatedAtDescIdDesc(tenantId, blId, id, pageable)
                .map(m -> new MaterialMovementResponse(
                    m.getId(), m.getType().name(), m.getQuantity(), m.getStockAfter(), m.getReason(),
                    m.getReferenceType(), m.getReferenceId(), m.getCreatedBy(), m.getCreatedAt())));
    }

    private ProdMaterial findMaterial(Long id, Long tenantId, Long blId, boolean activeOnly) {
        return (activeOnly
                ? materialRepository.findByIdAndTenantIdAndBusinessLineIdAndDeletedAtIsNull(id, tenantId, blId)
                : materialRepository.findById(id))
            .filter(m -> m.getTenantId().equals(tenantId) && m.getBusinessLineId().equals(blId)
                && (!activeOnly || !m.isDeleted()))
            .orElseThrow(() -> BusinessException.notFound("Material", id));
    }

    private List<ProdMaterial> lockMaterials(Long tenantId, Long blId, List<Long> ids) {
        if (ids.isEmpty()) return List.of();
        List<Long> sorted = ids.stream().distinct().sorted().toList();
        List<ProdMaterial> locked = materialRepository.findForUpdate(tenantId, blId, sorted);
        if (locked.size() != sorted.size()) {
            throw BusinessException.notFound("Material", sorted.stream()
                .filter(id -> locked.stream().noneMatch(m -> m.getId().equals(id)))
                .findFirst().orElse(-1L));
        }
        return locked;
    }

    private void saveMovement(Long tenantId, Long blId, ProdMaterial material, ProdMovementType type,
                              int quantity, String reason, String referenceType, Long referenceId) {
        movementRepository.save(ProdMaterialMovement.builder()
            .businessLineId(blId)
            .materialId(material.getId())
            .type(type)
            .quantity(quantity)
            .stockAfter(material.getStock())
            .reason(reason)
            .referenceType(referenceType)
            .referenceId(referenceId)
            .build());
    }

    private MaterialResponse toResponse(ProdMaterial m, boolean inUse) {
        return new MaterialResponse(
            m.getId(), m.getCode(), m.getReference(), m.getUnit(), m.getPurchasePackSize(),
            m.getStock(), m.getMinStock(), m.getMinPurchase(), m.getPurchasePrice(), inUse);
    }

    // ---------------------------------------------------------- recipes / UI

    @Transactional(readOnly = true)
    public List<ProductOptionResponse> listProductOptions() {
        Long tenantId = TenantContext.require();
        Long blId = requireEnabledBusinessLine();
        Map<Long, Integer> targets = settingsRepository.findByTenantIdAndBusinessLineId(tenantId, blId).stream()
            .collect(Collectors.toMap(ProdProductSettings::getProductId, ProdProductSettings::getDailyTarget));
        Set<Long> withRecipe = recipeRepository.findByTenantIdAndBusinessLineId(tenantId, blId).stream()
            .map(ProdRecipe::getProductId)
            .collect(Collectors.toSet());
        return productRepository.findAllByTenantIdAndBusinessLine(tenantId, blId).stream()
            .map(p -> new ProductOptionResponse(
                p.getId(), p.getCode(), p.getReference(), targets.get(p.getId()), withRecipe.contains(p.getId())))
            .toList();
    }

    @Transactional(readOnly = true)
    public RecipeResponse getRecipe(Long productId) {
        Long tenantId = TenantContext.require();
        Long blId = requireEnabledBusinessLine();
        Product product = findProductInLine(tenantId, blId, productId);
        Integer target = settingsRepository.findByTenantIdAndBusinessLineIdAndProductId(tenantId, blId, productId)
            .map(ProdProductSettings::getDailyTarget)
            .orElse(null);
        Map<Long, String> labels = materialLabels(tenantId, blId);
        List<RecipeResponse.Item> items = recipeRepository
            .findByTenantIdAndBusinessLineIdAndProductId(tenantId, blId, productId).stream()
            .sorted(Comparator.comparingLong(ProdRecipe::getMaterialId))
            .map(r -> new RecipeResponse.Item(
                r.getMaterialId(), labels.getOrDefault(r.getMaterialId(), "#" + r.getMaterialId()),
                r.getQuantityPerUnit()))
            .toList();
        return new RecipeResponse(product.getId(), product.getReference(), target, items);
    }

    @Transactional
    public RecipeResponse saveRecipe(Long productId, SaveRecipeRequest request) {
        Long tenantId = TenantContext.require();
        Long blId = requireEnabledBusinessLine();
        Product product = findProductInLine(tenantId, blId, productId);

        List<SaveRecipeRequest.Entry> entries = request.materials() != null ? request.materials() : List.of();
        Set<Long> distinct = new HashSet<>();
        for (SaveRecipeRequest.Entry e : entries) {
            if (e.quantityPerUnit() <= 0) {
                throw new BusinessException("La cantidad por unidad del material debe ser mayor a cero");
            }
            if (!distinct.add(e.materialId())) {
                throw new BusinessException("La receta no puede repetir el mismo material");
            }
        }
        Set<Long> validMaterials = materialRepository
            .findByTenantIdAndBusinessLineIdAndDeletedAtIsNullOrderByReferenceAsc(tenantId, blId).stream()
            .map(ProdMaterial::getId)
            .collect(Collectors.toSet());
        for (SaveRecipeRequest.Entry e : entries) {
            if (!validMaterials.contains(e.materialId())) {
                throw BusinessException.notFound("Material", e.materialId());
            }
        }

        recipeRepository.deleteByTenantIdAndBusinessLineIdAndProductId(tenantId, blId, productId);
        for (SaveRecipeRequest.Entry e : entries) {
            recipeRepository.save(ProdRecipe.builder()
                .businessLineId(blId)
                .productId(productId)
                .materialId(e.materialId())
                .quantityPerUnit(e.quantityPerUnit())
                .build());
        }

        Optional<ProdProductSettings> existing =
            settingsRepository.findByTenantIdAndBusinessLineIdAndProductId(tenantId, blId, productId);
        if (request.dailyTarget() == null) {
            existing.ifPresent(settingsRepository::delete);
        } else if (existing.isPresent()) {
            ProdProductSettings settings = existing.get();
            settings.setDailyTarget(request.dailyTarget());
            settingsRepository.save(settings);
        } else {
            settingsRepository.save(ProdProductSettings.builder()
                .businessLineId(blId)
                .productId(productId)
                .dailyTarget(request.dailyTarget())
                .build());
        }

        auditService.log("UPDATE", "PRODUCTION", "ProdRecipe", productId,
            "Receta actualizada de " + product.getReference() + " (" + entries.size() + " materiales)", null);
        return getRecipe(productId);
    }

    private Product findProductInLine(Long tenantId, Long blId, Long productId) {
        return productRepository.findAllByTenantIdAndBusinessLine(tenantId, blId).stream()
            .filter(p -> p.getId().equals(productId))
            .findFirst()
            .orElseThrow(() -> BusinessException.notFound("Producto", productId));
    }

    private Map<Long, String> materialLabels(Long tenantId, Long blId) {
        return materialRepository.findByTenantIdAndBusinessLineIdAndDeletedAtIsNullOrderByReferenceAsc(tenantId, blId)
            .stream()
            .collect(Collectors.toMap(ProdMaterial::getId, ProdMaterial::getReference));
    }

    // ---------------------------------------------------------- production runs

    @Transactional
    public ProductionRunResponse createRun(CreateProductionRunRequest request) {
        Long tenantId = TenantContext.require();
        Long blId = requireEnabledBusinessLine();
        LocalDate runDate = request.runDate() != null ? request.runDate() : LocalDate.now();
        validateRunDate(runDate, tenantId);

        // 1. Validate products and aggregate material requirements before any mutation.
        Map<Long, Integer> productQuantities = new TreeMap<>();
        Map<Long, List<ProdRecipe>> recipesByProduct = new HashMap<>();
        Map<Long, Integer> materialNeeds = new TreeMap<>();
        int totalUnits = 0;
        for (CreateProductionRunRequest.Item item : request.items()) {
            Product product = findProductInLine(tenantId, blId, item.productId());
            if (product.isBlocked()) {
                throw new BusinessException("El producto '%s' está bloqueado".formatted(product.getReference()));
            }
            productQuantities.merge(product.getId(), item.quantity(), Integer::sum);
            totalUnits += item.quantity();
            List<ProdRecipe> recipes = recipeRepository
                .findByTenantIdAndBusinessLineIdAndProductId(tenantId, blId, product.getId()).stream()
                .sorted(Comparator.comparingLong(ProdRecipe::getMaterialId))
                .toList();
            recipesByProduct.put(product.getId(), recipes);
            for (ProdRecipe recipe : recipes) {
                materialNeeds.merge(recipe.getMaterialId(),
                    Math.multiplyExact(item.quantity(), recipe.getQuantityPerUnit()), Integer::sum);
            }
        }

        // 2. Lock all materials in ascending id order, then validate aggregated stock.
        List<ProdMaterial> locked = lockMaterials(tenantId, blId, new ArrayList<>(materialNeeds.keySet()));
        Map<Long, ProdMaterial> materialById = locked.stream()
            .collect(Collectors.toMap(ProdMaterial::getId, Function.identity()));
        for (ProdMaterial material : locked) {
            int required = materialNeeds.get(material.getId());
            if (material.getStock() < required) {
                int maxProducible = totalUnits > 0 && required > 0
                    ? (int) Math.floorDiv((long) material.getStock() * totalUnits, required) : 0;
                throw new BusinessException(HttpStatus.CONFLICT,
                    "Material insuficiente: %s (requerido: %d, disponible: %d, máximo producible: %d)"
                        .formatted(material.getReference(), required, material.getStock(), maxProducible));
            }
        }

        // 3. Persist run, increase product stock via the shared StockService, consume materials with snapshot.
        String code = sequenceService.nextCode("PRODUCTION_RUN");
        ProdRun run = runRepository.save(ProdRun.builder()
            .businessLineId(blId)
            .code(code)
            .runDate(runDate)
            .status("ACTIVE")
            .comment(request.comment())
            .build());

        for (Map.Entry<Long, Integer> entry : productQuantities.entrySet()) {
            Long productId = entry.getKey();
            int quantity = entry.getValue();
            ProdRunItem runItem = runItemRepository.save(ProdRunItem.builder()
                .businessLineId(blId)
                .runId(run.getId())
                .productId(productId)
                .quantity(quantity)
                .build());

            stockService.adjustStock(productId, MovementType.ADJUSTMENT_IN, quantity,
                "PRODUCTION_RUN", run.getId(), "Producción " + code);

            for (ProdRecipe recipe : recipesByProduct.getOrDefault(productId, List.of())) {
                ProdMaterial material = materialById.get(recipe.getMaterialId());
                int consumed = Math.multiplyExact(quantity, recipe.getQuantityPerUnit());
                material.setStock(material.getStock() - consumed);
                materialRepository.save(material);
                consumptionRepository.save(ProdRunConsumption.builder()
                    .businessLineId(blId)
                    .runItemId(runItem.getId())
                    .materialId(material.getId())
                    .quantityPerUnit(recipe.getQuantityPerUnit())
                    .quantityConsumed(consumed)
                    .build());
                saveMovement(tenantId, blId, material, ProdMovementType.CONSUMPTION_OUT, -consumed,
                    "Consumo por producción " + code, "PRODUCTION_RUN", run.getId());
            }
        }

        auditService.log("CREATE", "PRODUCTION", "ProdRun", run.getId(),
            "Producción registrada: " + code + " (" + totalUnits + " unidades)", null);
        return toResponse(run);
    }

    @Transactional(readOnly = true)
    public PageResponse<ProductionRunResponse> listRuns(Pageable pageable) {
        Long tenantId = TenantContext.require();
        Long blId = requireEnabledBusinessLine();
        return PageResponse.from(runRepository
            .findByTenantIdAndBusinessLineIdOrderByRunDateDescIdDesc(tenantId, blId, pageable)
            .map(this::toResponse));
    }

    @Transactional(readOnly = true)
    public ProductionRunResponse getRun(Long id) {
        Long tenantId = TenantContext.require();
        Long blId = requireEnabledBusinessLine();
        return toResponse(findRun(id, tenantId, blId));
    }

    @Transactional
    public ProductionRunResponse cancelRun(Long id) {
        Long tenantId = TenantContext.require();
        Long blId = requireEnabledBusinessLine();
        ProdRun run = findRun(id, tenantId, blId);
        if (run.isCancelled()) {
            throw BusinessException.conflict("La producción " + run.getCode() + " ya está anulada");
        }

        List<ProdRunItem> items = runItemRepository.findByTenantIdAndBusinessLineIdAndRunId(tenantId, blId, id);
        Map<Long, Integer> producedByProduct = new TreeMap<>();
        for (ProdRunItem item : items) {
            producedByProduct.merge(item.getProductId(), item.getQuantity(), Integer::sum);
        }
        // RN-23: cannot cancel if product stock in this business line no longer covers production.
        for (Map.Entry<Long, Integer> entry : producedByProduct.entrySet()) {
            int available = productStockRepository
                .findByProductIdAndBusinessLineId(entry.getKey(), blId)
                .map(ProductStock::getStock)
                .orElse(0);
            if (available < entry.getValue()) {
                throw new BusinessException(HttpStatus.CONFLICT,
                    "PRODUCTION_CANNOT_BE_CANCELLED: no hay stock suficiente del producto %d (disponible: %d, producido: %d). Corrija con un ajuste negativo con motivo."
                        .formatted(entry.getKey(), available, entry.getValue()));
            }
        }

        List<ProdRunConsumption> consumptions = consumptionRepository
            .findByTenantIdAndBusinessLineIdAndRunItemIdIn(tenantId, blId,
                items.stream().map(ProdRunItem::getId).toList());
        Map<Long, Integer> restoreNeeds = new TreeMap<>();
        for (ProdRunConsumption c : consumptions) {
            restoreNeeds.merge(c.getMaterialId(), c.getQuantityConsumed(), Integer::sum);
        }

        // Lock materials in ascending id order before changing any stock.
        List<ProdMaterial> locked = lockMaterials(tenantId, blId, new ArrayList<>(restoreNeeds.keySet()));
        for (ProdMaterial material : locked) {
            int restore = restoreNeeds.get(material.getId());
            material.setStock(material.getStock() + restore);
            materialRepository.save(material);
            saveMovement(tenantId, blId, material, ProdMovementType.CANCEL_RETURN_IN, restore,
                "Anulación de producción " + run.getCode(), "PRODUCTION_CANCEL", run.getId());
        }
        for (Map.Entry<Long, Integer> entry : producedByProduct.entrySet()) {
            stockService.adjustStock(entry.getKey(), MovementType.ADJUSTMENT_OUT, entry.getValue(),
                "PRODUCTION_CANCEL", run.getId(), "Anulación de producción " + run.getCode());
        }

        run.setStatus("CANCELLED");
        runRepository.save(run);
        auditService.log("CANCEL", "PRODUCTION", "ProdRun", run.getId(),
            "Producción anulada: " + run.getCode(), null);
        return toResponse(run);
    }

    private ProdRun findRun(Long id, Long tenantId, Long blId) {
        return runRepository.findByIdAndTenantIdAndBusinessLineId(id, tenantId, blId)
            .orElseThrow(() -> BusinessException.notFound("Producción", id));
    }

    private void validateRunDate(LocalDate runDate, Long tenantId) {
        LocalDate today = LocalDate.now();
        if (runDate.isAfter(today)) {
            throw new BusinessException("No es posible registrar producción con fecha futura");
        }
        if (runDate.isBefore(today.minusDays(7))) {
            throw new BusinessException("No es posible registrar producción con más de 7 días de fecha pasada");
        }
        if (runDate.isBefore(today)) {
            User user = userRepository.findByIdAndTenantId(CurrentUser.getUserId(), tenantId)
                .orElseThrow(() -> BusinessException.forbidden("Usuario no encontrado"));
            String role = user.getRole() != null && user.getRole().getName() != null
                ? user.getRole().getName().toLowerCase() : "";
            if (!role.equals("gerencial") && !role.equals("administrativo")) {
                throw BusinessException.forbidden(
                    "Solo Gerencial o Administrativo pueden registrar producción con fecha pasada");
            }
        }
    }

    private ProductionRunResponse toResponse(ProdRun run) {
        Long tenantId = run.getTenantId();
        Long blId = run.getBusinessLineId();
        List<ProdRunItem> items = runItemRepository.findByTenantIdAndBusinessLineIdAndRunId(tenantId, blId, run.getId());
        Map<Long, String> productLabels = productRepository.findAllByTenantIdAndBusinessLine(tenantId, blId).stream()
            .collect(Collectors.toMap(Product::getId, Product::getReference, (a, b) -> a));
        Map<Long, String> materialLabels = new HashMap<>();
        for (ProdMaterial m : materialRepository.findAllById(
                consumptionRepository.findByTenantIdAndBusinessLineIdAndRunItemIdIn(tenantId, blId,
                    items.stream().map(ProdRunItem::getId).toList()).stream()
                    .map(ProdRunConsumption::getMaterialId).distinct().toList())) {
            materialLabels.put(m.getId(), m.getReference());
        }
        Map<Long, List<ProdRunConsumption>> consumptionsByItem = consumptionRepository
            .findByTenantIdAndBusinessLineIdAndRunItemIdIn(tenantId, blId,
                items.stream().map(ProdRunItem::getId).toList()).stream()
            .collect(Collectors.groupingBy(ProdRunConsumption::getRunItemId));

        List<ProductionRunResponse.Item> responseItems = items.stream()
            .sorted(Comparator.comparingLong(ProdRunItem::getProductId))
            .map(item -> new ProductionRunResponse.Item(
                item.getProductId(),
                productLabels.getOrDefault(item.getProductId(), "#" + item.getProductId()),
                item.getQuantity(),
                consumptionsByItem.getOrDefault(item.getId(), List.of()).stream()
                    .sorted(Comparator.comparingLong(ProdRunConsumption::getMaterialId))
                    .map(c -> new ProductionRunResponse.Consumption(
                        c.getMaterialId(),
                        materialLabels.getOrDefault(c.getMaterialId(), "#" + c.getMaterialId()),
                        c.getQuantityPerUnit(),
                        c.getQuantityConsumed()))
                    .toList()))
            .toList();
        return new ProductionRunResponse(
            run.getId(), run.getCode(), run.getRunDate(), run.getStatus(), run.getComment(),
            run.getCreatedBy(), run.getCreatedAt() != null ? run.getCreatedAt().toString() : null,
            responseItems);
    }
}
