import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LucideBookOpen,
  LucideChevronDown,
  LucideChevronRight,
  LucideClipboardList,
  LucideDollarSign,
  LucideDownload,
  LucideExternalLink,
  LucideFileText,
  LucidePlay,
  LucideLayoutGrid,
  LucidePackage,
  LucideSearch,
  LucideSettings,
  LucideShoppingCart,
  LucideTruck,
  LucideUsers,
} from '@lucide/angular';

interface ManualSection {
  id: string;
  title: string;
  icon: string;
  description: string;
  items: ManualItem[];
}

interface ManualItem {
  title: string;
  content: string;
}

interface VideoCard {
  youtubeId: string;
  badge: string;
  title: string;
  description: string;
  /** Shown on the thumbnail, e.g. "2:38". */
  duration?: string;
}

@Component({
  selector: 'app-user-manual-view',
  imports: [
    FormsModule,
    LucideBookOpen,
    LucideChevronDown,
    LucideChevronRight,
    LucideClipboardList,
    LucideDownload,
    LucideExternalLink,
    LucideDollarSign,
    LucideFileText,
    LucideLayoutGrid,
    LucidePackage,
    LucidePlay,
    LucideSearch,
    LucideSettings,
    LucideShoppingCart,
    LucideTruck,
    LucideUsers,
  ],
  templateUrl: './user-manual-view.html',
})
export class UserManualView {
  protected readonly searchQuery = signal('');
  protected readonly expandedSections = signal<Set<string>>(new Set());

  protected readonly videos: VideoCard[] = [
    {
      youtubeId: 'D4tdKwugYj4',
      badge: 'Presentación',
      title: 'Conoce ICONS en 2 minutos',
      description:
        'Un recorrido rápido por todo lo que puedes hacer con ICONS: inventario, ventas, pedidos, compras, despachos y cierre de caja.',
      duration: '2:38',
    },
    {
      youtubeId: 'wosJ1D7pRd4',
      badge: 'Video Tutorial',
      title: 'Aprende a usar ICONS',
      description:
        'Mira este video tutorial completo para aprender a utilizar todas las funcionalidades del sistema ICONS paso a paso.',
    },
  ];

  protected readonly sections: ManualSection[] = [
    {
      id: 'dashboard',
      title: 'Panel Principal (Dashboard)',
      icon: 'layout-grid',
      description: 'Visualización general del estado del negocio.',
      items: [
        {
          title: '¿Qué es el Dashboard?',
          content: 'El Dashboard es la pantalla principal del sistema. Muestra un resumen en tiempo real de las métricas clave del negocio: ventas del día, pedidos pendientes, stock bajo, capital disponible y rentabilidad. Las tarjetas KPI en la parte superior muestran los indicadores más importantes.',
        },
        {
          title: 'Tarjetas KPI',
          content: 'Las tarjetas KPI (Key Performance Indicators) muestran métricas como: Ventas del día, Capital disponible, Stock total, Productos activos, entre otros. Cada tarjeta tiene un indicador de tendencia que muestra si el valor subió o bajó respecto al periodo anterior.',
        },
        {
          title: 'Historial Financiero',
          content: 'El historial financiero muestra las transacciones recientes del negocio organizadas cronológicamente. Puedes filtrar por tipo de transacción (ventas, compras, productos) y ver el impacto financiero de cada operación.',
        },
        {
          title: 'Card de Rentabilidad — Margen de Rentabilidad',
          content: 'El porcentaje de margen de rentabilidad indica cuánto de cada peso que ingresa por ventas se convierte en ganancia neta. Por ejemplo, un margen del 38% significa que de cada $100 vendidos, $38 son utilidad después de descontar costos y gastos.',
        },
        {
          title: 'Card de Rentabilidad — Estructura de Ingresos',
          content: 'Muestra cómo se distribuye cada peso que entra por ventas. Se divide en tres partes: Utilidad (verde) es la ganancia neta que queda después de todo; Costos (cyan) es lo que costó comprar la mercancía vendida (costo de adquisición); Gastos (ámbar) son los gastos operativos del negocio (transporte, servicios, etc.). La barra visual muestra la proporción de cada uno sobre el ingreso total.',
        },
        {
          title: 'Card de Rentabilidad — Canales de Venta',
          content: 'En el pie de la tarjeta se muestra la distribución por canal: Mostrador indica el porcentaje de ventas directas (sin pedido); Pedidos indica el porcentaje vendido a través de pedidos agrupados; Variantes muestra el impacto en pesos de haber usado variantes de precio (positivo significa que se vendió por encima del precio base, negativo por debajo).',
        },
        {
          title: 'Card de Capital Disponible — Liquidez Inmediata Neta',
          content: 'Es la plata que realmente puedes usar ahora mismo. Se calcula como: Caja total (todo el dinero en caja y bancos) menos las Órdenes de Compra pendientes (POs), que es dinero comprometido que debes pagar a proveedores. Ejemplo: si tienes $228.100 en caja y $103.200 en POs pendientes, tu liquidez neta es $124.900.',
        },
        {
          title: 'Card de Capital Disponible — Distribución de Capital de Trabajo',
          content: 'Muestra cómo está repartido todo el capital que tiene el negocio trabajando. Se divide en: Líquido (cyan) es el dinero disponible en caja y bancos que puedes usar de inmediato; Cartera (ámbar) es la plata que te deben los clientes por ventas a crédito o pendientes de pago; Stock (índigo) es el valor total del inventario en bodega. Un negocio sano debe tener un balance entre los tres, aunque es normal que el stock sea el porcentaje más alto.',
        },
        {
          title: 'Card de Capital Disponible — Por Cobrar e Inventario',
          content: 'Por Cobrar muestra el monto total de las cuentas por cobrar a clientes (ventas que no se han pagado). Inventario muestra el valor total de los productos en stock calculado con su precio de compra. Debajo aparecen las Órdenes de Compra comprometidas: la cantidad de POs pendientes y el monto total que se debe a proveedores.',
        },
      ],
    },
    {
      id: 'products',
      title: 'Productos',
      icon: 'package',
      description: 'Gestión del catálogo de productos, precios y stock.',
      items: [
        {
          title: 'Crear un producto',
          content: 'Para crear un producto, haz clic en el botón "+" flotante en la esquina inferior derecha. Completa el formulario con: referencia (nombre), código, categoría, precio de venta, precio de compra, stock inicial y unidad de medida. El sistema calculará automáticamente el margen de ganancia.',
        },
        {
          title: 'Variantes de precio',
          content: 'Los productos pueden tener variantes de precio (ej: "Mayoreo", "Docena", "Media docena"). Para agregar variantes, usa la sección "Variantes de Precio" en el formulario de creación/edición. Cada variante tiene un nombre y un precio. Las variantes se muestran debajo del precio base en el detalle del producto.',
        },
        {
          title: 'Variante por unidad (paquete)',
          content: 'Si vendes un producto tanto en paquete como por unidad, puedes vincular una variante de unidad. Activa la opción "Configurar variante por unidad" e indica cuántas unidades contiene el paquete, el precio de venta y compra por unidad. El sistema creará automáticamente un producto vinculado.',
        },
        {
          title: 'Buscar productos',
          content: 'Usa la barra de búsqueda en la parte superior para filtrar productos por nombre o código. También puedes filtrar por categoría usando los chips de categorías que aparecen debajo de la búsqueda.',
        },
        {
          title: 'Detalle de producto',
          content: 'Al hacer clic en un producto se abre el panel de detalle que muestra: precio de venta (en verde), variantes de precio, precio de compra, margen, stock actual, categoría, código y si tiene productos vinculados.',
        },
      ],
    },
    {
      id: 'sales',
      title: 'Ventas',
      icon: 'dollar-sign',
      description: 'Registro y gestión de ventas, agrupamiento en pedidos.',
      items: [
        {
          title: 'Registrar una venta',
          content: 'Haz clic en el botón "+" flotante para abrir el modal de nueva venta. Selecciona el cliente, producto, cantidad y precio. Si el producto tiene variantes de precio, puedes seleccionar la variante deseada. La venta se registra inmediatamente y aparece en la tabla de ventas del día.',
        },
        {
          title: 'Agrupar ventas en un pedido',
          content: 'Para agrupar ventas en un pedido: 1) Usa el botón "Seleccionar por cliente" para seleccionar todas las ventas de un cliente específico. 2) Se necesitan mínimo 3 productos distintos para poder agrupar. 3) Todas las ventas deben ser del mismo cliente. 4) Haz clic en "Agrupar en Pedido". Al agrupar, las ventas individuales se eliminan y solo el pedido genera impacto financiero.',
        },
        {
          title: 'Selección de ventas',
          content: 'El botón "Seleccionar por cliente" muestra un dropdown con todos los clientes disponibles. Al seleccionar un cliente, se marcan todas sus ventas. Para deseleccionar, usa el botón "Deseleccionar". Los checkboxes individuales por fila también están disponibles.',
        },
        {
          title: 'Filtrar ventas históricas',
          content: 'Usa los controles de fecha para filtrar las ventas por periodo. Por defecto se muestran los últimos 7 días. También puedes buscar por producto o cliente usando la barra de búsqueda.',
        },
        {
          title: 'Estado de pago',
          content: 'Cada venta tiene un estado de pago: Pagado, Pendiente o Crédito. Puedes cambiar el estado haciendo clic en el chip de estado en la tabla de ventas.',
        },
      ],
    },
    {
      id: 'orders',
      title: 'Pedidos',
      icon: 'clipboard-list',
      description: 'Creación, edición y seguimiento de pedidos.',
      items: [
        {
          title: 'Crear un pedido',
          content: 'Haz clic en "Crear Pedido" o el botón "+". Selecciona el cliente, agrega productos al pedido (mínimo 3 productos de diferente nominación), especifica cantidades y precios. El sistema calcula automáticamente el total.',
        },
        {
          title: 'Reglas del pedido',
          content: 'Un pedido requiere mínimo 3 productos distintos (no repetidos). Si solo agregas 1 o 2 productos diferentes, el botón de crear/guardar permanecerá desactivado y verás una advertencia indicando cuántos productos distintos tienes.',
        },
        {
          title: 'Programar pedido',
          content: 'Los pedidos pueden ser programados para una fecha futura. Usa el drawer de programación para establecer fecha de entrega, notas y presupuesto. El presupuesto máximo se calcula automáticamente basado en el capital disponible.',
        },
        {
          title: 'Estados del pedido',
          content: 'Los pedidos pueden estar en estado: Pendiente, En Proceso, Completado o Cancelado. Puedes cambiar el estado desde las acciones del pedido. Un pedido completado genera impacto financiero positivo.',
        },
      ],
    },
    {
      id: 'purchase-orders',
      title: 'Órdenes de Compra',
      icon: 'shopping-cart',
      description: 'Gestión de compras a proveedores y reabastecimiento.',
      items: [
        {
          title: 'Crear orden de compra',
          content: 'Navega a "Orden de Compra" en el menú lateral. Selecciona el proveedor, agrega los productos que deseas comprar con sus cantidades y precios de compra. El sistema calculará el costo total de la orden.',
        },
        {
          title: 'Reabastecer stock',
          content: 'Cuando una orden de compra es recibida, usa la opción "Reabastecer Stock" para actualizar el inventario. Verifica las cantidades recibidas contra las pedidas y confirma la recepción.',
        },
        {
          title: 'Detalle de orden',
          content: 'El detalle de una orden muestra: proveedor, productos solicitados, cantidades, precios unitarios, subtotales y el total general. También muestra el estado de la orden y un historial de cambios.',
        },
      ],
    },
    {
      id: 'clients',
      title: 'Clientes',
      icon: 'users',
      description: 'Gestión de la cartera de clientes.',
      items: [
        {
          title: 'Agregar cliente',
          content: 'Haz clic en el botón "+" para crear un nuevo cliente. Completa los datos: nombre, teléfono, correo electrónico, dirección y notas adicionales. Los clientes están disponibles para seleccionar en ventas y pedidos.',
        },
        {
          title: 'Buscar clientes',
          content: 'Usa la barra de búsqueda para encontrar clientes por nombre, teléfono o correo electrónico. La búsqueda filtra en tiempo real.',
        },
      ],
    },
    {
      id: 'suppliers',
      title: 'Proveedores',
      icon: 'truck',
      description: 'Gestión de proveedores para órdenes de compra.',
      items: [
        {
          title: 'Agregar proveedor',
          content: 'Crea un nuevo proveedor con sus datos de contacto: nombre de empresa, contacto, teléfono, correo y dirección. Los proveedores están disponibles al crear órdenes de compra.',
        },
      ],
    },
    {
      id: 'dispatches',
      title: 'Despachos',
      icon: 'truck',
      description: 'Control de entregas y despachos de pedidos.',
      items: [
        {
          title: 'Gestionar despachos',
          content: 'El módulo de despachos permite registrar y dar seguimiento a las entregas de pedidos. Puedes asignar transportistas, registrar fechas de envío y confirmar la entrega.',
        },
      ],
    },
    {
      id: 'settings',
      title: 'Configuración',
      icon: 'settings',
      description: 'Ajustes del sistema y configuración de la empresa.',
      items: [
        {
          title: 'Ajustes generales',
          content: 'En la sección de Ajustes puedes configurar: información de la empresa, logo, colores del tema, formato de moneda, zona horaria y otros parámetros del sistema.',
        },
        {
          title: 'Gestión de usuarios',
          content: 'Los administradores pueden crear y gestionar cuentas de usuario desde el módulo de Usuarios. Cada usuario tiene un rol asignado que determina sus permisos de acceso a los diferentes módulos del sistema.',
        },
      ],
    },
  ];

  protected toggleSection(id: string): void {
    this.expandedSections.update((set) => {
      const next = new Set(set);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  protected isSectionExpanded(id: string): boolean {
    return this.expandedSections().has(id);
  }

  protected filteredSections(): ManualSection[] {
    const q = this.searchQuery().toLowerCase().trim();
    if (!q) return this.sections;

    return this.sections
      .map((section) => ({
        ...section,
        items: section.items.filter(
          (item) =>
            item.title.toLowerCase().includes(q) || item.content.toLowerCase().includes(q),
        ),
      }))
      .filter(
        (section) =>
          section.title.toLowerCase().includes(q) ||
          section.description.toLowerCase().includes(q) ||
          section.items.length > 0,
      );
  }

  protected getIconName(icon: string): string {
    return icon;
  }
}
