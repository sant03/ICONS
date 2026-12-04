/**
 * Ported 1:1 from "ICONS UI V.2/src/types.ts".
 *
 * The original union had no `profile` value (the personal profile was the
 * `users` view). `profile` was added when the Users module was split into the
 * module list (`users`) and the personal profile editor (`profile`).
 * `clients` / `suppliers` were added with the Clients/Prov module (the two
 * tabs of the same screen, one route each).
 * `purchase-orders` / `purchase-order-detail` were added with the Orden de
 * Compra module: the sidebar opens the list (`purchase-orders`), every card of
 * it links to the document detail (`purchase-order-detail`), and
 * `purchase-order` stays the "Crear Nueva Orden de Compra" form.
 */
export type ViewMode =
  | 'welcome'
  | 'login'
  | 'register'
  | 'dashboard'
  | 'sales'
  | 'orders'
  | 'purchase-orders'
  | 'purchase-order-detail'
  | 'purchase-order-restock'
  | 'purchase-order'
  | 'users'
  | 'profile'
  | 'products'
  | 'settings'
  | 'clients'
  | 'suppliers'
  | 'dispatches'
  | 'reconciliation';

export type ThemeMode = 'light' | 'dark';

export interface Transaction {
  id: string;
  module: 'Ventas' | 'Compras' | 'Productos';
  description: string;
  status: 'Completado' | 'En Proceso' | 'Verificado' | 'Pendiente' | 'Cancelado';
  amount: string;
  date?: string;
  client?: string;
}

/**
 * Payment state of a sale, ported from "ICONS COMPLETE/src/types/sales.ts"
 * (`estadoPago`). Drives the "ESTADO DE PAGO" column of the Sales module.
 */
export type PaymentStatus = 'Pagado' | 'Parcial' | 'Debe';

export interface SaleRecord {
  id: string;
  backendId?: number;
  client: string;
  product: string;
  quantity: number;
  /** Unit price of the record; `total` is always `quantity * unitPrice`. */
  unitPrice: number;
  total: number;
  date: string;
  code?: string;
  status?: 'Completado' | 'Pendiente' | 'Reembolsado';
  /** "ESTADO DE PAGO" column (Pagado / Parcial / Debe). */
  paymentStatus: PaymentStatus;
  /** Amount the client has paid so far. */
  amountPaid?: number;
  /** Amount still owed. */
  amountDue?: number;
  /** Free notes shown by the edit modal. */
  notes?: string;
}

export interface OrderItem {
  id: string;
  orderNumber: string;
  status: 'COMPLETED' | 'PENDING' | 'CANCELLED';
  client: string;
  date: string;
  units: number;
  totalAmount?: number;
  amountPaid?: number;
  amountDue?: number;
  itemsSummary?: string;
  paymentStatus?: string;
  comments?: string;
  availableForDispatch?: boolean;
  customerId?: number;
  items?: { productId: number; productName: string; productCode?: string | null; quantity: number; unitPrice: number; total: number }[];
}

/**
 * Unit of measure of a catalog item, ported from
 * "ICONS COMPLETE/src/types/inventory.ts" (`unidadMedida`).
 */
export type ProductUnit = 'Und' | 'Pqt' | 'Kg' | 'Lb';

/**
 * Product of the Productos module (grid by category + detail sidebar), ported
 * 1:1 from "ICONS COMPLETE/src/types/inventory.ts" (`Product`):
 *   referencia -> name · codigo -> code · cantidad -> stock
 *   precioVenta -> unitPrice · precioCompra -> purchasePrice
 *   minimoCompra -> minPurchase · unidadMedida -> unit · porAgotarse -> status
 */
export interface ProductCatalogItem {
  id: string;
  name: string;
  code: string;
  stock: number;
  unitPrice: number;
  purchasePrice: number;
  /** Replenishment target used by automatic purchase orders. */
  minPurchase: number;
  /** Stock threshold below which the product is flagged as low stock. */
  minStock: number;
  unit: ProductUnit;
  /** Derived by the store on every write: 0 -> OUT_OF_STOCK, <= minStock -> LOW_STOCK. */
  status: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
  category: string;
  imageUrl?: string | null;
  linkedProductId?: number | null;
  unitsPerPackage?: number | null;
  linkedProductCode?: string | null;
  linkedProductReference?: string | null;
  totalPackagesOpened?: number;
  linkedProductStock?: number | null;
}

export interface AuditLog {
  id: string;
  dateTime: string;
  description: string;
  category: 'Creation' | 'Edit' | 'System' | 'Report' | 'Auth';
  action: string;
}

export interface AvatarConfig {
  zoom: number;
  offsetX: number;
  offsetY: number;
  rotation: number;
  ringColor: 'cyan' | 'emerald' | 'indigo' | 'none';
  filter?: 'none' | 'grayscale' | 'warm' | 'cool' | 'contrast';
}

export interface UserProfile {
  username: string;
  fullName: string;
  idNumber: string;
  memberSince: string;
  dateOfBirth: string;
  age: number;
  phone: string;
  landline?: string;
  email: string;
  role: string;
  positionName: string;
  avatarUrl: string;
  avatarConfig?: AvatarConfig;
  status: 'ACTIVE' | 'LOCKED' | 'RESTRICTED' | 'SUSPENDED' | 'DEACTIVATED';
  suspendedUntil?: string | null;
}

/** Role buckets used by the Users module filter pills. */
export type StaffGroup = 'Administrativos' | 'Gerenciales' | 'Auxiliares' | 'Delivery';

/** One entry of the "Actividad Reciente" feed of a staff member. */
export interface UserActivity {
  id: string;
  description: string;
  date: string;
  time: string;
}

/**
 * A member of the personal list of the Users module. Extends the personal
 * `UserProfile` with the role group (filter pills) and the activity feed.
 */
export interface StaffMember extends UserProfile {
  group: StaffGroup;
  activities: UserActivity[];
}

/** One row of the Clientes tab of the Clients/Prov module. */
export interface Client {
  id: string;
  name: string;
  /** National ID shown as `CC / ID: …` in the list and the detail card. */
  docId: string;
  phone: string;
  email: string;
  address: string;
  avatarUrl?: string;
}

/** One row of the Proveedores tab of the Clients/Prov module. */
export interface Supplier {
  id: string;
  name: string;
  /** Supplier code shown as `Código Prov: …` in the list. */
  code: string;
  phone: string;
  email: string;
  address: string;
  avatarUrl?: string;
}

/** One line of the item table of an Orden de Compra. */
export interface PurchaseOrderItem {
  productId: string;
  product: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

/**
 * Purchase order document of the Orden de Compra module (list + detail views).
 * Ported 1:1 from "ICONS COMPLETE/src/types/inventory.ts".
 */
export interface PurchaseOrder {
  /** e.g. "Orden 003" */
  id: string;
  /** Short order number used in the URL of the detail view, e.g. "003". */
  orderNo: string;
  date: string;
  madeOn: string;
  receptionDate: string;
  status: 'Disponible' | 'Usada' | 'Pendiente' | 'Cancelada';
  supplierId?: number | null;
  supplier: string;
  supplierAddress?: string;
  supplierPhone?: string;
  supplierEmail?: string;
  madeBy: string;
  user: string;
  area: string;
  paymentMethod: string;
  items: PurchaseOrderItem[];
  total: number;
  totalProducts: number;
  approvedBy?: string;
}

export type NotificationType =
  | 'welcome'
  | 'reminder'
  | 'attendance'
  | 'message'
  | 'order'
  | 'stock'
  | 'user'
  | 'payment'
  | 'system'
  | 'alert';

export interface NotificationItem {
  id: string;
  title: string;
  description: string;
  time: string;
  type: NotificationType;
  read: boolean;
  link?: string;
}

export type DispatchStatus = 'POR_ASIGNAR' | 'ASIGNADO' | 'EN_CAMINO' | 'ENTREGADO' | 'RECHAZADO';

export type DriverStatus = 'DISPONIBLE' | 'EN_RUTA' | 'INACTIVO';

export interface DeliveryDriver {
  id: string;
  name: string;
  phone: string;
  vehicle: string;
  plate: string;
  zone: string;
  status: DriverStatus;
  avatarInitials: string;
}

export interface DispatchHistoryEntry {
  timestamp: string;
  event: string;
  actor: string;
}

export interface DispatchRecord {
  id: string;
  dispatchCode: string;
  orderId: string;
  orderNumber: string;
  client: string;
  address: string;
  phone: string;
  zone: string;
  units: number;
  totalAmount: number;
  assignedDriverId: string | null;
  status: DispatchStatus;
  priority: 'NORMAL' | 'URGENTE';
  scheduledDate: string;
  assignedAt?: string;
  rejectedByDriverName?: string;
  rejectionReason?: string;
  notes?: string;
  history: DispatchHistoryEntry[];
}

export type TriggerMode = 'schedule' | 'stock' | 'hybrid';
export type RecurrenceFrequency = 'once' | 'daily' | 'weekly' | 'biweekly' | 'monthly';

export interface ScheduledOrderRule {
  id: string;
  backendId?: number;
  name: string;
  supplier: string;
  templateOrderId?: number | null;
  templateCode?: string | null;
  templateMissing?: boolean;
  triggerMode: TriggerMode;
  frequency: RecurrenceFrequency;
  startDate: string;
  executionTime: string;
  weekDays: string[];
  autoApprove: boolean;
  maxBudget: number;
  notifyEmail: boolean;
  estimatedTotal: number;
  itemsCount: number;
  active: boolean;
  createdAt: string;
}

