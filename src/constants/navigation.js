import { BarChart3, CalendarClock, LayoutDashboard, Package, ReceiptIndianRupee, Settings, Truck, Users } from 'lucide-react';

export const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, key: 'd' },
  { id: 'billing', label: 'New Bill', icon: ReceiptIndianRupee, key: 'b' },
  { id: 'inventory', label: 'Medicine Inventory', short: 'Inventory', icon: Package, key: 'i' },
  { id: 'patients', label: 'Patients', icon: Users, key: 'p' },
  { id: 'expiry', label: 'Expiry Management', short: 'Expiry', icon: CalendarClock, key: 'e' },
  { id: 'reports', label: 'Sales & Reports', short: 'Reports', icon: BarChart3, key: 'r' },
  { id: 'suppliers', label: 'Suppliers', icon: Truck, key: 's' },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const pageTitle = (id) => NAV.find((n) => n.id === id)?.label || 'Dashboard';
