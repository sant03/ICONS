package com.plastyfreddy.icons.shared.businessline;

public final class BusinessLineContext {

    private static final ThreadLocal<Long> CURRENT_BUSINESS_LINE = new ThreadLocal<>();

    private BusinessLineContext() {}

    public static void set(Long businessLineId) {
        CURRENT_BUSINESS_LINE.set(businessLineId);
    }

    public static Long get() {
        return CURRENT_BUSINESS_LINE.get();
    }

    public static void clear() {
        CURRENT_BUSINESS_LINE.remove();
    }
}
