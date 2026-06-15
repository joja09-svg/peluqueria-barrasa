/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Service, Stylist, Appointment, WorkingHours } from "./types";

export const SERVICES: Service[] = [
  {
    id: "corte-chico",
    name: "Corte Caballero / Barba",
    durationMin: 30,
    price: 18,
    icon: "Scissors",
    color: "bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400"
  },
  {
    id: "corte-chica",
    name: "Corte y Peinado Señora",
    durationMin: 60,
    price: 35,
    icon: "Sparkles",
    color: "bg-purple-50 text-purple-600 dark:bg-purple-950/40 dark:text-purple-400"
  },
  {
    id: "color-balayage",
    name: "Tinte o Mechas Balayage",
    durationMin: 120,
    price: 75,
    icon: "Paintbrush",
    color: "bg-pink-50 text-pink-600 dark:bg-pink-950/40 dark:text-pink-400"
  },
  {
    id: "tratamiento-hidratante",
    name: "Tratamiento de Brillo / Keratina",
    durationMin: 60,
    price: 45,
    icon: "Flame",
    color: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400"
  },
  {
    id: "peinado-evento",
    name: "Marcado y Peinado Especial",
    durationMin: 45,
    price: 28,
    icon: "Heart",
    color: "bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400"
  }
];

// In Peluquería Barrasa, Angelines (the owner) is the main stylist.
export const STYLISTS: Stylist[] = [
  { id: "st-1", name: "Angelines Barrasa", avatar: "👩‍💼", specialty: "Directora y Estilista Senior" },
  { id: "st-2", name: "Marta Rioja", avatar: "👩‍🎨", specialty: "Especialista en Color y Tendencias" }
];

// 2026 Spain Nationals and Logroño local holidays
export const LOGRONO_HOLIDAYS_2026: Record<string, string> = {
  "2026-01-01": "Año Nuevo (Nacional)",
  "2026-01-06": "Epifanía del Señor / Reyes (Nacional)",
  "2026-04-02": "Jueves Santo (La Rioja)",
  "2026-04-03": "Viernes Santo (Nacional)",
  "2026-05-01": "Día del Trabajo (Nacional)",
  "2026-06-09": "Día de La Rioja (Autonómico)",
  "2026-06-11": "San Bernabé (Patrón de Logroño)",
  "2026-08-15": "Asunción de la Virgen (Nacional)",
  "2026-09-21": "San Mateo (Día Autonómico / Fiesta Mayor de Logroño)",
  "2026-10-12": "Fiesta Nacional de España (Nacional)",
  "2026-11-02": "Lunes siguiente a Todos los Santos (Festivo en La Rioja)",
  "2026-12-07": "Lunes siguiente a la Constitución (Traslado en La Rioja)",
  "2026-12-08": "Inmaculada Concepción (Nacional)",
  "2026-12-25": "Navidad / Natividad del Señor (Nacional)"
};

export function getHolidayName(dateStr: string): string | null {
  return LOGRONO_HOLIDAYS_2026[dateStr] || null;
}

function getDayOfWeekFromStr(dateStr: string): number {
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    return new Date(year, month, day).getDay();
  }
  return new Date(dateStr).getDay();
}

export function getWorkingHours(dateStr: string): WorkingHours | null {
  const dayOfWeek = getDayOfWeekFromStr(dateStr); // 0 is Sunday, 6 is Saturday
  
  // Checking Logroño holiday first
  if (getHolidayName(dateStr)) {
    return null;
  }
  
  if (dayOfWeek === 0) return null; // Sunday - Closed
  if (dayOfWeek === 1 || dayOfWeek === 2 || dayOfWeek === 3) {
    return { open: "09:00", close: "15:00" };
  }
  if (dayOfWeek === 4 || dayOfWeek === 5) {
    return { open: "09:00", close: "20:00" };
  }
  if (dayOfWeek === 6) {
    return { open: "09:00", close: "13:00" };
  }
  return null;
}

export function getTimeSlotsForDate(dateStr: string): string[] {
  if (getHolidayName(dateStr)) return [];
  
  const day = getDayOfWeekFromStr(dateStr); // 0 is Sunday, 6 is Saturday
  if (day === 0) return [];
  
  if (day === 1 || day === 2 || day === 3) { // Monday, Tuesday, Wednesday: 09:00 a 15:00
    return ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "13:00", "13:30", "14:00", "14:30"];
  }
  if (day === 4 || day === 5) { // Thursday, Friday: 09:00 a 13:30, y 16:30 a 20:00
    return [
      "09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "13:00", "13:30",
      "16:30", "17:00", "17:30", "18:00", "18:30", "19:00", "19:30", "20:00"
    ];
  }
  if (day === 6) { // Saturday: 09:00 a 13:00
    return ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30"];
  }
  return [];
}

// Inicializado vacío para que el administrador añada sus propios clientes en tiempo real.
export const INITIAL_APPOINTMENTS: Appointment[] = [];
