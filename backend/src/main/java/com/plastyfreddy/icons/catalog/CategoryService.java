package com.plastyfreddy.icons.catalog;

import com.plastyfreddy.icons.businessline.domain.BusinessLine;
import com.plastyfreddy.icons.businessline.domain.BusinessLineRepository;
import com.plastyfreddy.icons.catalog.domain.Category;
import com.plastyfreddy.icons.catalog.domain.CategoryRepository;
import com.plastyfreddy.icons.catalog.domain.ProductRepository;
import com.plastyfreddy.icons.catalog.dto.*;
import com.plastyfreddy.icons.shared.businessline.BusinessLineContext;
import com.plastyfreddy.icons.shared.exception.BusinessException;
import com.plastyfreddy.icons.shared.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;

@Service
@RequiredArgsConstructor
public class CategoryService {

    private final CategoryRepository categoryRepository;
    private final ProductRepository productRepository;
    private final BusinessLineRepository businessLineRepository;

    @Transactional(readOnly = true)
    public List<CategoryResponse> list() {
        Long tenantId = TenantContext.require();
        Long blId = BusinessLineContext.get();
        List<Category> categories;
        if (blId != null) {
            categories = categoryRepository.findByTenantIdAndBusinessLine(tenantId, blId);
        } else {
            categories = categoryRepository.findByTenantIdAndDeletedAtIsNullOrderByNameAsc(tenantId);
        }
        return categories.stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public CategoryResponse getById(Long id) {
        return toResponse(findOrFail(id));
    }

    @Transactional
    public CategoryResponse create(CreateCategoryRequest request) {
        Long tenantId = TenantContext.require();

        if (categoryRepository.existsByTenantIdAndNameAndDeletedAtIsNull(tenantId, request.name())) {
            throw BusinessException.conflict("Ya existe una categoría con ese nombre");
        }

        Category category = Category.builder()
            .name(request.name())
            .build();

        if (request.businessLineIds() != null && !request.businessLineIds().isEmpty()) {
            category.setBusinessLines(new HashSet<>(businessLineRepository.findAllById(request.businessLineIds())));
        } else {
            Long blId = BusinessLineContext.get();
            if (blId != null) {
                businessLineRepository.findById(blId).ifPresent(bl -> category.setBusinessLines(new HashSet<>(List.of(bl))));
            }
        }

        return toResponse(categoryRepository.save(category));
    }

    @Transactional
    public CategoryResponse update(Long id, UpdateCategoryRequest request) {
        Long tenantId = TenantContext.require();
        Category category = findOrFail(id);

        if (request.name() != null && !request.name().equals(category.getName())) {
            if (categoryRepository.existsByTenantIdAndNameAndDeletedAtIsNull(tenantId, request.name())) {
                throw BusinessException.conflict("Ya existe una categoría con ese nombre");
            }
            category.setName(request.name());
        }

        if (request.businessLineIds() != null) {
            category.setBusinessLines(new HashSet<>(businessLineRepository.findAllById(request.businessLineIds())));
        }

        return toResponse(category);
    }

    @Transactional
    public void delete(Long id) {
        Long tenantId = TenantContext.require();
        Category category = findOrFail(id);
        if (productRepository.existsByTenantIdAndCategoryIdAndDeletedAtIsNull(tenantId, category.getId())) {
            throw BusinessException.conflict("No se puede eliminar la categoría porque tiene productos asociados");
        }
        category.softDelete();
    }

    private Category findOrFail(Long id) {
        Long tenantId = TenantContext.require();
        return categoryRepository.findByIdAndTenantIdAndDeletedAtIsNull(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Categoría", id));
    }

    private CategoryResponse toResponse(Category c) {
        Long tenantId = TenantContext.require();
        long productCount = productRepository.countByTenantIdAndCategoryIdAndDeletedAtIsNull(tenantId, c.getId());
        List<Long> blIds = c.getBusinessLines().stream().map(BusinessLine::getId).sorted().toList();
        return new CategoryResponse(c.getId(), c.getName(), c.getStatus(), productCount, blIds);
    }
}
