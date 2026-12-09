package com.plastyfreddy.icons.catalog;

import com.plastyfreddy.icons.audit.AuditService;
import com.plastyfreddy.icons.businessline.domain.BusinessLine;
import com.plastyfreddy.icons.businessline.domain.BusinessLineRepository;
import com.plastyfreddy.icons.catalog.domain.*;
import com.plastyfreddy.icons.catalog.dto.*;
import com.plastyfreddy.icons.shared.businessline.BusinessLineContext;
import com.plastyfreddy.icons.shared.exception.BusinessException;
import com.plastyfreddy.icons.shared.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ProductService {

    private final ProductRepository productRepository;
    private final ProductStockRepository productStockRepository;
    private final CategoryRepository categoryRepository;
    private final BusinessLineRepository businessLineRepository;
    private final StockMovementRepository stockMovementRepository;
    private final StockService stockService;
    private final AuditService auditService;
    private final ProductPriceVariantRepository priceVariantRepository;

    @Transactional(readOnly = true)
    public Page<ProductResponse> list(String search, Long categoryId, Pageable pageable) {
        Long tenantId = TenantContext.require();
        Long blId = BusinessLineContext.get();

        Page<Product> page;
        if (search != null && !search.isBlank()) {
            page = productRepository.searchByTenantIdAndBusinessLine(tenantId, blId, search.trim(), pageable);
        } else if (categoryId != null) {
            page = productRepository.findByTenantIdAndCategoryIdAndBusinessLine(
                tenantId, categoryId, blId, pageable);
        } else {
            page = productRepository.findByTenantIdAndBusinessLine(tenantId, blId, pageable);
        }

        List<Long> ids = page.getContent().stream().map(Product::getId).toList();
        Map<Long, List<ProductPriceVariant>> variantsByProduct = loadVariantsByProduct(tenantId, ids);
        return page.map(p -> toResponse(p, variantsByProduct.getOrDefault(p.getId(), List.of())));
    }

    @Transactional(readOnly = true)
    public ProductResponse getById(Long id) {
        Long tenantId = TenantContext.require();
        Product product = findOrFail(id);
        return toResponse(product, priceVariantRepository.findByTenantIdAndProductIdOrderByIdAsc(tenantId, product.getId()));
    }

    @Transactional
    public ProductResponse create(CreateProductRequest request) {
        Long tenantId = TenantContext.require();
        validateStockThresholds(request.minPurchase(), request.minStock());

        Category category = categoryRepository.findByIdAndTenantIdAndDeletedAtIsNull(request.categoryId(), tenantId)
            .orElseThrow(() -> BusinessException.notFound("Categoría", request.categoryId()));

        String prefix = categoryPrefix(category.getName());

        if (request.unitsPerPackage() != null && request.unitsPerPackage() > 0) {
            return createWithPackageVariant(request, tenantId, prefix);
        }

        if (productRepository.existsByTenantIdAndReferenceAndDeletedAtIsNull(tenantId, request.reference())) {
            throw BusinessException.conflict("Ya existe un producto con esa referencia");
        }

        int nextNum = productRepository.findMaxCodeNumberByPrefix(tenantId, prefix) + 1;
        String code = prefix + "-" + nextNum;

        Product product = Product.builder()
            .code(code)
            .reference(request.reference())
            .categoryId(request.categoryId())
            .stock(request.stock())
            .minPurchase(request.minPurchase())
            .minStock(request.minStock())
            .purchasePrice(request.purchasePrice())
            .salePrice(request.salePrice())
            .unit(request.unit() != null ? request.unit() : "Und")
            .imageUrl(request.imageUrl())
            .businessLines(resolveBusinessLines(request.businessLineIds()))
            .build();

        product = productRepository.save(product);
        createStockEntries(product);
        List<ProductPriceVariant> variants = replacePriceVariants(tenantId, product.getId(), request.priceVariants());
        auditService.log("CREATE", "PRODUCTS", "Product", product.getId(),
            "Producto creado: " + product.getReference(), null);
        return toResponse(product, variants);
    }

    private ProductResponse createWithPackageVariant(CreateProductRequest request, Long tenantId, String prefix) {
        String pkgRef = request.reference() + " (Pqt)";
        String undRef = request.reference() + " (Und)";

        if (productRepository.existsByTenantIdAndReferenceAndDeletedAtIsNull(tenantId, pkgRef)) {
            throw BusinessException.conflict("Ya existe un producto con la referencia: " + pkgRef);
        }
        if (productRepository.existsByTenantIdAndReferenceAndDeletedAtIsNull(tenantId, undRef)) {
            throw BusinessException.conflict("Ya existe un producto con la referencia: " + undRef);
        }

        if (request.unitSalePrice() == null || request.unitPurchasePrice() == null) {
            throw new BusinessException("Los precios unitarios son obligatorios para productos con presentación por paquete y unidad");
        }

        int nextNum = productRepository.findMaxCodeNumberByPrefix(tenantId, prefix) + 1;

        Product packageProduct = Product.builder()
            .code(prefix + "-" + nextNum)
            .reference(pkgRef)
            .categoryId(request.categoryId())
            .stock(request.stock())
            .minPurchase(request.minPurchase())
            .minStock(request.minStock())
            .purchasePrice(request.purchasePrice())
            .salePrice(request.salePrice())
            .unit("Pqt")
            .imageUrl(request.imageUrl())
            .unitsPerPackage(request.unitsPerPackage())
            .businessLines(resolveBusinessLines(request.businessLineIds()))
            .build();
        packageProduct = productRepository.save(packageProduct);
        createStockEntries(packageProduct);

        Product unitProduct = Product.builder()
            .code(prefix + "-" + (nextNum + 1))
            .reference(undRef)
            .categoryId(request.categoryId())
            .stock(0)
            .minPurchase(1)
            .minStock(0)
            .purchasePrice(request.unitPurchasePrice())
            .salePrice(request.unitSalePrice())
            .unit("Und")
            .imageUrl(request.imageUrl())
            .linkedProductId(packageProduct.getId())
            .businessLines(resolveBusinessLines(request.businessLineIds()))
            .build();
        unitProduct = productRepository.save(unitProduct);
        createStockEntries(unitProduct);

        packageProduct.setLinkedProductId(unitProduct.getId());
        productRepository.save(packageProduct);

        List<ProductPriceVariant> variants = replacePriceVariants(tenantId, packageProduct.getId(), request.priceVariants());
        auditService.log("CREATE", "PRODUCTS", "Product", packageProduct.getId(),
            "Producto creado: " + packageProduct.getReference(), null);
        return toResponse(packageProduct, variants);
    }

    @Transactional
    public ProductResponse breakPackage(Long packageProductId, int quantity) {
        Long tenantId = TenantContext.require();
        Product packageProduct = productRepository.findForUpdate(packageProductId, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Producto", packageProductId));

        if (packageProduct.getUnitsPerPackage() == null || packageProduct.getLinkedProductId() == null) {
            throw new BusinessException("Este producto no es un producto tipo paquete vinculado");
        }

        Long blId = BusinessLineContext.get();
        int availableStock = blId != null
            ? productStockRepository.findByProductIdAndBusinessLineId(packageProductId, blId)
                .map(ProductStock::getStock).orElse(0)
            : packageProduct.getStock();
        if (availableStock < quantity) {
            throw new BusinessException("Stock insuficiente de paquetes (disponible: %d, solicitado: %d)"
                .formatted(availableStock, quantity));
        }

        int totalUnits = quantity * packageProduct.getUnitsPerPackage();
        String notes = "Apertura de %d paquete(s) → %d unidades".formatted(quantity, totalUnits);

        stockService.adjustStock(packageProductId, MovementType.PACKAGE_BREAK_OUT, quantity, "PACKAGE_BREAK", null, notes);
        stockService.adjustStock(packageProduct.getLinkedProductId(), MovementType.PACKAGE_BREAK_IN, totalUnits, "PACKAGE_BREAK", packageProductId, notes);

        Product refreshed = productRepository.findByIdAndTenantIdAndDeletedAtIsNull(packageProductId, tenantId).orElseThrow();
        return toResponse(refreshed, priceVariantRepository.findByTenantIdAndProductIdOrderByIdAsc(tenantId, refreshed.getId()));
    }

    @Transactional
    public ProductResponse linkVariant(Long id, LinkVariantRequest request) {
        Long tenantId = TenantContext.require();
        Product source = findOrFail(id);

        if (source.getLinkedProductId() != null) {
            throw new BusinessException("Este producto ya tiene un producto vinculado");
        }

        String sourceUnit = source.getUnit();
        if (!"Pqt".equals(sourceUnit) && !"Und".equals(sourceUnit)) {
            throw new BusinessException("Solo se pueden vincular productos con unidad Pqt o Und");
        }

        boolean sourceIsPackage = "Pqt".equals(sourceUnit);
        String variantUnit = sourceIsPackage ? "Und" : "Pqt";

        String baseRef = source.getReference().replaceAll("\\s*\\((Pqt|Und)\\)$", "");
        String variantRef = baseRef + " (" + variantUnit + ")";

        if (productRepository.existsByTenantIdAndReferenceAndDeletedAtIsNull(tenantId, variantRef)) {
            throw BusinessException.conflict("Ya existe un producto con la referencia: " + variantRef);
        }

        String sourceRef = baseRef + " (" + sourceUnit + ")";
        if (!source.getReference().equals(sourceRef)) {
            source.setReference(sourceRef);
        }

        String prefix = source.getCode().replaceAll("-\\d+$", "");
        int nextNum = productRepository.findMaxCodeNumberByPrefix(tenantId, prefix) + 1;

        Product variant = Product.builder()
            .code(prefix + "-" + nextNum)
            .reference(variantRef)
            .categoryId(source.getCategoryId())
            .stock(0)
            .minPurchase(1)
            .minStock(0)
            .purchasePrice(request.variantPurchasePrice())
            .salePrice(request.variantSalePrice())
            .unit(variantUnit)
            .imageUrl(source.getImageUrl())
            .linkedProductId(source.getId())
            .businessLines(new HashSet<>(source.getBusinessLines()))
            .build();

        if (sourceIsPackage) {
            source.setUnitsPerPackage(request.unitsPerPackage());
        } else {
            variant.setUnitsPerPackage(request.unitsPerPackage());
        }

        variant = productRepository.save(variant);
        createStockEntries(variant);
        source.setLinkedProductId(variant.getId());
        productRepository.save(source);

        return toResponse(source, priceVariantRepository.findByTenantIdAndProductIdOrderByIdAsc(tenantId, source.getId()));
    }

    @Transactional
    public ProductResponse update(Long id, UpdateProductRequest request) {
        Long tenantId = TenantContext.require();
        Product product = findOrFail(id);
        int previousStock = product.getStock();
        int previousMinStock = product.getMinStock();

        if (request.reference() != null && !request.reference().equals(product.getReference())) {
            if (productRepository.existsByTenantIdAndReferenceAndDeletedAtIsNull(tenantId, request.reference())) {
                throw BusinessException.conflict("Ya existe un producto con esa referencia");
            }
            product.setReference(request.reference());
        }
        if (request.categoryId() != null) {
            categoryRepository.findByIdAndTenantIdAndDeletedAtIsNull(request.categoryId(), tenantId)
                .orElseThrow(() -> BusinessException.notFound("Categoría", request.categoryId()));
            product.setCategoryId(request.categoryId());
        }
        int nextMinPurchase = request.minPurchase() != null ? request.minPurchase() : product.getMinPurchase();
        int nextMinStock = request.minStock() != null ? request.minStock() : product.getMinStock();
        if (request.minPurchase() != null || request.minStock() != null) {
            validateStockThresholds(nextMinPurchase, nextMinStock);
        }

        if (request.stock() != null) {
            Long blId = BusinessLineContext.get();
            if (blId != null) {
                ProductStock ps = productStockRepository.findByProductIdAndBusinessLineId(product.getId(), blId)
                    .orElseGet(() -> ProductStock.builder()
                        .productId(product.getId()).businessLineId(blId).stock(0).minStock(0).build());
                ps.setStock(request.stock());
                if (request.minStock() != null) ps.setMinStock(request.minStock());
                productStockRepository.save(ps);
                product.setStock(productStockRepository.sumStockByProductId(product.getId()));
            } else {
                product.setStock(request.stock());
            }
        }
        if (request.minPurchase() != null) product.setMinPurchase(request.minPurchase());
        if (request.minStock() != null) {
            Long blId = BusinessLineContext.get();
            if (blId != null) {
                ProductStock ps = productStockRepository.findByProductIdAndBusinessLineId(product.getId(), blId)
                    .orElseGet(() -> ProductStock.builder()
                        .productId(product.getId()).businessLineId(blId).stock(0).minStock(0).build());
                ps.setMinStock(request.minStock());
                productStockRepository.save(ps);
            }
            product.setMinStock(request.minStock());
        }
        if (request.purchasePrice() != null) product.setPurchasePrice(request.purchasePrice());
        if (request.salePrice() != null) product.setSalePrice(request.salePrice());
        if (request.unit() != null) product.setUnit(request.unit());
        if (request.blocked() != null) product.setBlocked(request.blocked());
        if (request.imageUrl() != null) product.setImageUrl(request.imageUrl());
        if (request.unitsPerPackage() != null) product.setUnitsPerPackage(request.unitsPerPackage());
        if (request.businessLineIds() != null) {
            product.setBusinessLines(resolveBusinessLines(request.businessLineIds()));
            createStockEntries(product);
        }

        List<ProductPriceVariant> variants;
        if (request.priceVariants() != null) {
            variants = replacePriceVariants(tenantId, product.getId(), request.priceVariants());
        } else {
            variants = priceVariantRepository.findByTenantIdAndProductIdOrderByIdAsc(tenantId, product.getId());
        }

        stockService.notifyStockThresholdIfNeeded(tenantId, product, previousStock, product.getStock(), previousMinStock);

        auditService.log("UPDATE", "PRODUCTS", "Product", product.getId(),
            "Producto actualizado: " + product.getReference(), null);
        return toResponse(product, variants);
    }

    @Transactional
    public void delete(Long id) {
        Long tenantId = TenantContext.require();
        Product product = findOrFail(id);
        int totalStock = productStockRepository.sumStockByProductId(product.getId());
        if (totalStock > 0 || product.getStock() > 0) {
            throw new BusinessException("No se puede eliminar un producto con stock disponible");
        }

        if (product.getLinkedProductId() != null) {
            Product linked = productRepository.findById(product.getLinkedProductId()).orElse(null);
            if (linked != null && linked.getDeletedAt() == null && linked.getTenantId().equals(tenantId)) {
                boolean isPackage = product.getUnitsPerPackage() != null;
                if (isPackage) {
                    throw new BusinessException(
                        "No se puede eliminar la variante paquete porque tiene una variante unidad vinculada. Elimina primero la variante unidad.");
                }

                // Deleting unit variant: detach package side
                linked.setLinkedProductId(null);
                linked.setUnitsPerPackage(null);
                String baseRef = linked.getReference().replaceAll("\\s*\\((Pqt|Und)\\)$", "");
                if (!baseRef.equals(linked.getReference())
                        && !productRepository.existsByTenantIdAndReferenceAndDeletedAtIsNull(tenantId, baseRef)) {
                    linked.setReference(baseRef);
                }
                productRepository.save(linked);
            }
        }

        product.setLinkedProductId(null);
        product.softDelete();
        priceVariantRepository.deleteByTenantIdAndProductId(tenantId, product.getId());
        auditService.log("DELETE", "PRODUCTS", "Product", product.getId(),
            "Producto eliminado: " + product.getReference(), null);
    }

    @Transactional
    public void toggleBlock(Long id) {
        Product product = findOrFail(id);
        product.setBlocked(!product.isBlocked());
        String action = product.isBlocked() ? "BLOCK" : "UNBLOCK";
        String desc = product.isBlocked() ? "Producto bloqueado: " : "Producto desbloqueado: ";
        auditService.log(action, "PRODUCTS", "Product", product.getId(),
            desc + product.getReference(), null);
    }

    private String categoryPrefix(String categoryName) {
        String[] words = categoryName.trim().split("\\s+");
        if (words.length >= 2) {
            return ("" + words[0].charAt(0) + words[1].charAt(0)).toUpperCase();
        }
        String word = words[0];
        return word.substring(0, Math.min(2, word.length())).toUpperCase();
    }

    private Product findOrFail(Long id) {
        Long tenantId = TenantContext.require();
        return productRepository.findByIdAndTenantIdAndDeletedAtIsNull(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Producto", id));
    }

    private void validateStockThresholds(int minPurchase, int minStock) {
        if (minPurchase < 1) {
            throw new BusinessException("El mínimo de compra debe ser mayor a 0");
        }
        if (minStock < 0) {
            throw new BusinessException("El mínimo en stock no puede ser negativo");
        }
        if (minPurchase <= minStock) {
            throw new BusinessException("El mínimo de compra debe ser mayor que el mínimo en stock");
        }
    }

    private List<ProductPriceVariant> replacePriceVariants(Long tenantId, Long productId, List<ProductPriceVariantRequest> requests) {
        priceVariantRepository.deleteByTenantIdAndProductId(tenantId, productId);
        if (requests == null || requests.isEmpty()) {
            return List.of();
        }

        Set<String> seen = new HashSet<>();
        List<ProductPriceVariant> toSave = new ArrayList<>();
        for (ProductPriceVariantRequest req : requests) {
            if (req == null) continue;
            String label = req.label() == null ? "" : req.label().trim();
            if (label.isEmpty()) {
                throw new BusinessException("El nombre de la variante de precio es obligatorio");
            }
            String key = label.toLowerCase(Locale.ROOT);
            if (!seen.add(key)) {
                throw new BusinessException("La variante de precio '" + label + "' está repetida");
            }
            if (req.price() == null) {
                throw new BusinessException("El precio de la variante '" + label + "' es obligatorio");
            }
            ProductPriceVariant variant = ProductPriceVariant.builder()
                .productId(productId)
                .label(label)
                .price(req.price())
                .build();
            variant.setTenantId(tenantId);
            toSave.add(variant);
        }

        if (toSave.isEmpty()) return List.of();
        return priceVariantRepository.saveAll(toSave);
    }

    private Map<Long, List<ProductPriceVariant>> loadVariantsByProduct(Long tenantId, List<Long> productIds) {
        if (productIds == null || productIds.isEmpty()) return Map.of();
        return priceVariantRepository.findByTenantIdAndProductIdInOrderByProductIdAscIdAsc(tenantId, productIds)
            .stream()
            .collect(Collectors.groupingBy(ProductPriceVariant::getProductId));
    }

    private ProductResponse toResponse(Product p) {
        Long tenantId = p.getTenantId() != null ? p.getTenantId() : TenantContext.get();
        List<ProductPriceVariant> variants = tenantId == null
            ? List.of()
            : priceVariantRepository.findByTenantIdAndProductIdOrderByIdAsc(tenantId, p.getId());
        return toResponse(p, variants);
    }

    private ProductResponse toResponse(Product p, List<ProductPriceVariant> variants) {
        String categoryName = null;
        if (p.getCategory() != null) {
            categoryName = p.getCategory().getName();
        }

        String linkedCode = null;
        String linkedRef = null;
        Integer linkedStock = null;
        if (p.getLinkedProductId() != null) {
            var linked = productRepository.findById(p.getLinkedProductId()).orElse(null);
            if (linked != null && linked.getDeletedAt() == null) {
                linkedCode = linked.getCode();
                linkedRef = linked.getReference();
                Long currentBl = BusinessLineContext.get();
                if (currentBl != null) {
                    linkedStock = productStockRepository.findByProductIdAndBusinessLineId(linked.getId(), currentBl)
                        .map(ProductStock::getStock).orElse(0);
                } else {
                    linkedStock = productStockRepository.sumStockByProductId(linked.getId());
                }
            }
        }

        Long tenantId = p.getTenantId();
        int totalOpened = 0;
        if (p.getUnitsPerPackage() != null && tenantId != null) {
            totalOpened = stockMovementRepository.sumQuantityByType(tenantId, p.getId(), MovementType.PACKAGE_BREAK_OUT);
        }

        List<ProductPriceVariantResponse> variantResponses = variants == null ? List.of() : variants.stream()
            .map(v -> new ProductPriceVariantResponse(v.getId(), v.getLabel(), v.getPrice()))
            .toList();

        int effectiveStock;
        int effectiveMinStock;
        Long blId = BusinessLineContext.get();
        if (blId != null) {
            ProductStock ps = productStockRepository.findByProductIdAndBusinessLineId(p.getId(), blId).orElse(null);
            effectiveStock = ps != null ? ps.getStock() : 0;
            effectiveMinStock = ps != null ? ps.getMinStock() : 0;
        } else {
            effectiveStock = productStockRepository.sumStockByProductId(p.getId());
            effectiveMinStock = p.getMinStock();
        }

        return new ProductResponse(
            p.getId(),
            p.getCode(),
            p.getReference(),
            p.getCategoryId(),
            categoryName,
            effectiveStock,
            p.getMinPurchase(),
            effectiveMinStock,
            p.getPurchasePrice(),
            p.getSalePrice(),
            p.getUnit(),
            p.getImageUrl(),
            p.isBlocked(),
            p.computeStatus(),
            p.getCreatedAt(),
            p.getLinkedProductId(),
            p.getUnitsPerPackage(),
            linkedCode,
            linkedRef,
            totalOpened,
            linkedStock,
            variantResponses,
            p.getBusinessLines().stream().map(BusinessLine::getId).sorted().toList()
        );
    }

    private void createStockEntries(Product product) {
        for (BusinessLine bl : product.getBusinessLines()) {
            boolean exists = productStockRepository.findByProductIdAndBusinessLineId(product.getId(), bl.getId()).isPresent();
            if (!exists) {
                boolean isFirst = productStockRepository.findByProductId(product.getId()).isEmpty();
                productStockRepository.save(ProductStock.builder()
                    .productId(product.getId())
                    .businessLineId(bl.getId())
                    .stock(isFirst ? product.getStock() : 0)
                    .minStock(isFirst ? product.getMinStock() : 0)
                    .build());
            }
        }
    }

    private Set<BusinessLine> resolveBusinessLines(java.util.List<Long> ids) {
        if (ids != null && !ids.isEmpty()) {
            return new HashSet<>(businessLineRepository.findAllById(ids));
        }
        Long blId = BusinessLineContext.get();
        if (blId != null) {
            return businessLineRepository.findById(blId)
                .map(bl -> new HashSet<>(List.of(bl)))
                .orElse(new HashSet<>());
        }
        return new HashSet<>();
    }
}
