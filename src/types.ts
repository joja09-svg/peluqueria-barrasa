/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Appointment {
  id: string;
  clientName: string;
  phone: string;
  serviceId: string;
  customServiceName?: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  durationMin: number;
  notes?: string;
  price: number;
  stylistID: string;
  status?: "pendiente" | "cobrada";
}

export interface Service {
  id: string;
  name: string;
  durationMin: number;
  price: number;
  icon: string;
  color: string;
}

export interface Stylist {
  id: string;
  name: string;
  avatar: string;
  specialty: string;
}

export interface WorkingHours {
  open: string; // "09:00"
  close: string; // "20:00"
}

export interface Sale {
  id: string;
  clientName: string;
  productName: string;
  quantity: number;
  price: number;
  total: number;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
}
