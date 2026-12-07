package com.plastyfreddy.icons.catalog;

import com.plastyfreddy.icons.audit.AuditService;
import com.plastyfreddy.icons.catalog.domain.*;
import com.plastyfreddy.icons.catalog.dto.*;
import com.plastyfreddy.icons.shared.exception.BusinessException;
import com.plastyfreddy.icons.shared.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ProductService {

    private final ProductRepository productRepository;
    private final CategoryRepository categoryRepository;
    private final StockMovementRepository stockMovementRepository;
    private final StockService stockService;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public Page<ProductResponse> list(String search, Long categoryId, Pageable pageable) {
        Long tenantId = TenantContext.require();

        Page<Product> page;
        if (search != null && !search.isBlank()) {
            page = productRepository.searchByTenantId(tenantId, search.trim(), pageable);
        } else if (categoryId != null) {
            page = productRepository.findByTenantIdAndCategoryIdAndDeletedAtIsNull(
                tenantId, categoryId, pageable);
        } else {
            page = productRepository.findByTenantIdAndDeletedAtIsNull(tenantId, pageable);
        }
        return page.map(this::toResponse);
    }

    @Transactional(readOnly = true)
    public ProductResponse getById(Long id) {
        return toResponse(findOrFail(id));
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
            .build();

        product = productRepository.save(product);
        auditService.log("CREATE", "PRODUCTS", "Product", product.getId(),
            "Producto creado: " + product.getReference(), null);
        return toResponse(product);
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
            .build();
        packageProduct = productRepository.save(packageProduct);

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
            .build();
        unitProduct = productRepository.save(unitProduct);

        packageProduct.setLinkedProductId(unitProduct.getId());
        productRepository.save(packageProduct);

        auditService.log("CREATE", "PRODUCTS", "Product", packageProduct.getId(),
            "Producto creado: " + packageProduct.getReference(), null);
        return toResponse(packageProduct);
    }

    @Transactional
    public ProductResponse breakPackage(Long packageProductId, int quantity) {
        Long tenantId = TenantContext.require();
        Product packageProduct = productRepository.findForUpdate(packageProductId, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Producto", packageProductId));

        if (packageProduct.getUnitsPerPackage() == null || packageProduct.getLinkedProductId() == null) {
            throw new BusinessException("Este producto no es un producto tipo paquete vinculado");
        }

        if (packageProduct.getStock() < quantity) {
            throw new BusinessException("Stock insuficiente de paquetes (disponible: %d, solicitado: %d)"
                .formatted(packageProduct.getStock(), quantity));
        }

        int totalUnits = quantity * packageProduct.getUnitsPerPackage();
        String notes = "Apertura de %d paquete(s) → %d unidades".formatted(quantity, totalUnits);

        stockService.adjustStock(packageProductId, MovementType.PACKAGE_BREAK_OUT, quantity, "PACKAGE_BREAK", null, notes);
        stockService.adjustStock(packageProduct.getLinkedProductId(), MovementType.PACKAGE_BREAK_IN, totalUnits, "PACKAGE_BREAK", packageProductId, notes);

        return toResponse(productRepository.findByIdAndTenantIdAndDeletedAtIsNull(packageProductId, tenantId).orElseThrow());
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
            .build();

        if (sourceIsPackage) {
            source.setUnitsPerPackage(request.unitsPerPackage());
        } else {
            variant.setUnitsPerPackage(request.unitsPerPackage());
        }

        variant = productRepository.save(variant);
        source.setLinkedProductId(variant.getId());
        productRepository.save(source);

        return toResponse(source);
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

        if (request.stock() != null) product.setStock(request.stock());
        if (request.minPurchase() != null) product.setMinPurchase(request.minPurchase());
        if (request.minStock() != null) product.setMinStock(request.minStock());
        if (request.purchasePrice() != null) product.setPurchasePrice(request.purchasePrice());
        if (request.salePrice() != null) product.setSalePrice(request.salePrice());
        if (request.unit() != null) product.setUnit(request.unit());
        if (request.blocked() != null) product.setBlocked(request.blocked());
        if (request.imageUrl() != null) product.setImageUrl(request.imageUrl());
        if (request.unitsPerPackage() != null) product.setUnitsPerPackage(request.unitsPerPackage());

        stockService.notifyStockThresholdIfNeeded(tenantId, product, previousStock, product.getStock(), previousMinStock);

        auditService.log("UPDATE", "PRODUCTS", "Product", product.getId(),
            "Producto actualizado: " + product.getReference(), null);
        return toResponse(product);
    }

    @Transactional
    public void delete(Long id) {
        Long tenantId = TenantContext.require();
        Product product = findOrFail(id);
        if (product.getStock() > 0) {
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

    private ProductResponse toResponse(Product p) {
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
                linkedStock = linked.getStock();
            }
        }

        Long tenantId = p.getTenantId();
        int totalOpened = 0;
        if (p.getUnitsPerPackage() != null && tenantId != null) {
            totalOpened = stockMovementRepository.sumQuantityByType(tenantId, p.getId(), MovementType.PACKAGE_BREAK_OUT);
        }

        return new ProductResponse(
            p.getId(),
            p.getCode(),
            p.getReference(),
            p.getCategoryId(),
            categoryName,
            p.getStock(),
            p.getMinPurchase(),
            p.getMinStock(),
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
            linkedStock
        );
    }
}
