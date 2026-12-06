package com.plastyfreddy.icons.customers.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CreateCustomerRequest(
    @NotBlank(message = "El nombre del cliente es obligatorio")
    @Size(max = 150)
    String name,

    @Size(max = 30)
    String docId,

    @Size(max = 20)
    String phone,

    @Pattern(regexp = "^$|^[A-Za-z0-9._%+\\-]+@[A-Za-z0-9.\\-]+\\.[A-Za-z]{2,}$", message = "El email no es válido")
    @Size(max = 150)
    String email,

    @Size(max = 300)
    String address
) {}
