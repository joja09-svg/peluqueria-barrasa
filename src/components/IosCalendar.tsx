/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Phone, Check, Trash2 } from "lucide-react";
import { Appointment } from "../types";
import { getHolidayName, SERVICES, getWorkingHours } from "../data";

interface IosCalendarProps {
  selectedDate: string; // YYYY-MM-DD
  onSelectDate: (dateStr: string) => void;
  appointments: Appointment[];
  onEditAppointment?: (app: Appointment) => void;
  onChargeAppointment?: (id: string) => void;
  onDeleteAppointment?: (id: string) => void;
}

const MONTHS_ES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

const DAYS_SHORT_ES = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

function convertTo12HourLocal(time24: string): string {
  if (!time24) return "";
  let cleaned = time24.trim().toUpperCase();
  cleaned = cleaned.replace(/\s+/g, " ");

  if (cleaned.endsWith("AM") || cleaned.endsWith("PM")) {
    const isPm = cleaned.endsWith("PM");
    const cleanTime = cleaned.replace("AM", "").replace("PM", "").trim();
    const parts = cleanTime.split(":");
    if (parts.length >= 2) {
      let hours = parseInt(parts[0], 10);
      const minutes = parts[1];
      if (hours === 0) {
        hours = 12;
      }
      const strHours = String(hours).padStart(2, "0");
      return `${strHours}:${minutes} ${isPm ? "PM" : "AM"}`;
    }
    return cleaned;
  }

  const parts = cleaned.split(":");
  if (parts.length < 2) return cleaned;
  let hours = parseInt(parts[0], 10);
  const minutes = parts[1];
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12;
  if (hours === 0) {
    hours = 12;
  }
  const strHours = String(hours).padStart(2, "0");
  return `${strHours}:${minutes} ${ampm}`;
}

function parseLocalDate(dateStr: string): Date {
  const parts = (dateStr || "").split("-");
  if (parts.length === 3) {
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const d = parseInt(parts[2], 10);
    return new Date(y, m, d, 12, 0, 0);
  }
  const parsed = new Date(dateStr);
  parsed.setHours(12, 0, 0, 0);
  return parsed;
}

export default function IosCalendar({
  selectedDate,
  onSelectDate,
  appointments,
  onEditAppointment,
  onChargeAppointment,
  onDeleteAppointment,
}: IosCalendarProps) {
  const [viewMode, setViewMode] = useState<"month" | "week">("month");
  const [appIdToDelete, setAppIdToDelete] = useState<string | null>(null);
  
  // We initialize the calendar in June 2026 (based on current time metadata)
  const initialDate = parseLocalDate(selectedDate || "2026-06-12");
  const [currentYear, setCurrentYear] = useState(initialDate.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(initialDate.getMonth()); // 0-indexed
  
  // Synchronize year and month view state with external actions
  useEffect(() => {
    const d = parseLocalDate(selectedDate);
    if (!isNaN(d.getTime())) {
      setCurrentYear(d.getFullYear());
      setCurrentMonth(d.getMonth());
    }
  }, [selectedDate]);

  const getTodayDateStr = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const parseLocalColorDate = (dateStr: string) => {
    return parseLocalDate(dateStr);
  };

  // Check if a cell date is "Today"
  const isToday = (dateStr: string) => dateStr === getTodayDateStr();

  // Check if a day is in the past compared to today (or if today's hours are already over)
  const isPastDay = (dateStr: string) => {
    const todayStr = getTodayDateStr();
    if (dateStr < todayStr) return true;
    if (dateStr === todayStr) {
      const now = new Date();
      const current24 = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const workingHours = getWorkingHours(dateStr);
      if (!workingHours) return true; // Sunday / Holiday is past/inactive
      return current24 >= workingHours.close;
    }
    return false;
  };

  // Navigador de semanas
  const shiftSelectedDate = (days: number) => {
    const parts = selectedDate.split("-");
    if (parts.length !== 3) return;
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    const dateObj = new Date(year, month, day, 12, 0, 0);
    dateObj.setDate(dateObj.getDate() + days);
    
    const yStr = dateObj.getFullYear();
    const mStr = String(dateObj.getMonth() + 1).padStart(2, "0");
    const dStr = String(dateObj.getDate()).padStart(2, "0");
    onSelectDate(`${yStr}-${mStr}-${dStr}`);
  };

  // Get total days in currently displayed month
  const getDaysInMonth = (year: number, month: number) => {
    return new Date(year, month + 1, 0, 12, 0, 0).getDate();
  };

  // Get weekday of the first day of the month (Monday-first adjustment)
  // standard: 0=Sun, 1=Mon, ..., 6=Sat
  // adjusted: 0=Mon, 1=Tue, ..., 5=Sat, 6=Sun
  const getFirstDayOffset = (year: number, month: number) => {
    const day = new Date(year, month, 1, 12, 0, 0).getDay();
    return day === 0 ? 6 : day - 1;
  };

  const daysInMonth = getDaysInMonth(currentYear, currentMonth);
  const firstDayOffset = getFirstDayOffset(currentYear, currentMonth);

  // Get previous month padding days
  const prevMonthIndex = currentMonth === 0 ? 11 : currentMonth - 1;
  const prevMonthYear = currentMonth === 0 ? currentYear - 1 : currentYear;
  const daysInPrevMonth = getDaysInMonth(prevMonthYear, prevMonthIndex);

  // Generate calendar grid
  const gridCells = [];

  // Previous month padding
  for (let i = firstDayOffset - 1; i >= 0; i--) {
    const dayNum = daysInPrevMonth - i;
    const dateStr = `${prevMonthYear}-${String(prevMonthIndex + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
    gridCells.push({
      dayNum,
      dateStr,
      isCurrentMonth: false,
    });
  }

  // Current month days
  for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
    const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
    gridCells.push({
      dayNum,
      dateStr,
      isCurrentMonth: true,
    });
  }

  // Next month padding to fill grid (6 rows of 7 = 42 cells)
  const totalCells = Math.ceil((firstDayOffset + daysInMonth) / 7) * 7;
  const nextMonthPadding = totalCells - gridCells.length;
  const nextMonthIndex = currentMonth === 11 ? 0 : currentMonth + 1;
  const nextMonthYear = currentMonth === 11 ? currentYear + 1 : currentYear;

  for (let i = 1; i <= nextMonthPadding; i++) {
    const dateStr = `${nextMonthYear}-${String(nextMonthIndex + 1).padStart(2, "0")}-${String(i).padStart(2, "0")}`;
    gridCells.push({
      dayNum: i,
      dateStr,
      isCurrentMonth: false,
    });
  }

  // Navigations
  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear(prev => prev - 1);
    } else {
      setCurrentMonth(prev => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear(prev => prev + 1);
    } else {
      setCurrentMonth(prev => prev + 1);
    }
  };

  const handleGoToToday = () => {
    const today = new Date();
    setCurrentYear(today.getFullYear());
    setCurrentMonth(today.getMonth());
    onSelectDate(getTodayDateStr());
  };

  // Check how many appointments are on a specific date
  const getAppointmentsForDate = (dateStr: string) => {
    return appointments.filter(app => app.date === dateStr);
  };

  // Helper to build the 7 week days for the selectedDate (Mon-Sun)
  const getWeekDaysForSelected = (baseDateStr: string) => {
    const parts = baseDateStr.split("-");
    if (parts.length !== 3) return [];
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    const dateObj = new Date(year, month, day, 12, 0, 0);
    
    // getDay() is 0 for Sunday, 1 for Monday, ..., 6 for Saturday
    const currentDayOfWeek = dateObj.getDay();
    // distance to Monday: if Sunday (0), distance is 6. Otherwise day - 1.
    const distanceToMonday = currentDayOfWeek === 0 ? 6 : currentDayOfWeek - 1;
    
    const monday = new Date(dateObj);
    monday.setDate(dateObj.getDate() - distanceToMonday);
    
    const weekDays = [];
    const weekdaysFull = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
    
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const yStr = d.getFullYear();
      const mStr = String(d.getMonth() + 1).padStart(2, "0");
      const dStr = String(d.getDate()).padStart(2, "0");
      const dateStr = `${yStr}-${mStr}-${dStr}`;
      
      weekDays.push({
        dateStr,
        dayNum: d.getDate(),
        dayNameFull: weekdaysFull[i],
        dayNameShort: DAYS_SHORT_ES[i],
        isSunday: i === 6,
        isSaturday: i === 5,
      });
    }
    return weekDays;
  };

  const weekDaysList = getWeekDaysForSelected(selectedDate);

  return (
    <div className="bg-gradient-to-b from-white to-slate-50 dark:from-slate-900 dark:to-slate-950 rounded-3xl border-t border-l border-r border-b-[6px] border-slate-200/50 dark:border-slate-800/60 border-b-slate-300 dark:border-b-slate-950 p-4 text-slate-900 dark:text-slate-100 transition-colors shadow-xs">
      
      {/* Calendar Header with Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2 border-b border-slate-100 dark:border-slate-800/40 pb-2">
        <div className="flex items-center gap-2">
          <span className={viewMode === "month" ? "text-blue-500" : "text-amber-500"}>
            <CalendarIcon size={18} />
          </span>
          <h2 className="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
            {viewMode === "month" ? (
              <>
                {MONTHS_ES[currentMonth]} <span className="font-light text-slate-400">{currentYear}</span>
              </>
            ) : (
              <>
                <span>Semana • {MONTHS_ES[currentMonth]}</span> <span className="font-light text-slate-400">{currentYear}</span>
              </>
            )}
          </h2>
        </div>

        {/* Action controls */}
        <div className="flex items-center gap-2 self-end sm:self-auto flex-wrap">
          {/* Segmented control: Mes | Semana (styled in ultra elegant 100% 3D layout!) */}
          <div className="flex items-center gap-1.5 text-xs font-extrabold font-mono">
            <button
              onClick={() => setViewMode("month")}
              className={`px-2.5 py-1 rounded-lg text-[10.5px] transition-all select-none cursor-pointer border-t border-l border-r ${
                viewMode === "month"
                  ? "bg-gradient-to-b from-blue-500 to-blue-600 text-white border-blue-400 border-b-[2.5px] border-b-blue-800 active:translate-y-[1.5px] active:border-b-[1px] shadow-3xs font-black uppercase tracking-wider"
                  : "bg-gradient-to-b from-white to-slate-50 dark:from-slate-800 dark:to-slate-850 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 border-b-[2.5px] border-b-slate-300 dark:border-b-slate-955 active:translate-y-[1.5px] active:border-b-[1px] hover:text-slate-750 dark:hover:text-slate-300 uppercase tracking-wider shadow-3xs"
              }`}
            >
              Mes
            </button>
            <button
              onClick={() => setViewMode("week")}
              className={`px-2.5 py-1 rounded-lg text-[10.5px] transition-all select-none cursor-pointer border-t border-l border-r ${
                viewMode === "week"
                  ? "bg-gradient-to-b from-blue-500 to-blue-600 text-white border-blue-400 border-b-[2.5px] border-b-blue-800 active:translate-y-[1.5px] active:border-b-[1px] shadow-3xs font-black uppercase tracking-wider"
                  : "bg-gradient-to-b from-white to-slate-50 dark:from-slate-800 dark:to-slate-850 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 border-b-[2.5px] border-b-slate-300 dark:border-b-slate-955 active:translate-y-[1.5px] active:border-b-[1px] hover:text-slate-755 dark:hover:text-slate-300 uppercase tracking-wider shadow-3xs"
              }`}
            >
              Semana
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {viewMode === "month" ? (
              <button
                onClick={handlePrevMonth}
                className="p-2 bg-gradient-to-b from-white to-slate-100 dark:from-slate-800 dark:to-slate-850 text-slate-600 dark:text-slate-300 rounded-xl select-none cursor-pointer border-t border-l border-r border-b-[4px] border-slate-200 dark:border-slate-750 border-b-slate-350 dark:border-b-slate-950 active:translate-y-[2px] active:border-b-[1.5px] shadow-3xs"
                aria-label="Mes anterior"
              >
                <ChevronLeft size={15} />
              </button>
            ) : (
              <button
                onClick={() => shiftSelectedDate(-7)}
                className="p-2 bg-gradient-to-b from-white to-slate-100 dark:from-slate-800 dark:to-slate-850 text-slate-600 dark:text-slate-300 rounded-xl select-none cursor-pointer border-t border-l border-r border-b-[4px] border-slate-200 dark:border-slate-750 border-b-slate-350 dark:border-b-slate-950 active:translate-y-[2px] active:border-b-[1.5px] shadow-3xs"
                aria-label="Semana anterior"
                title="Semana anterior"
              >
                <ChevronLeft size={15} />
              </button>
            )}
            {viewMode === "month" ? (
              <button
                onClick={handleNextMonth}
                className="p-2 bg-gradient-to-b from-white to-slate-100 dark:from-slate-800 dark:to-slate-850 text-slate-600 dark:text-slate-300 rounded-xl select-none cursor-pointer border-t border-l border-r border-b-[4px] border-slate-200 dark:border-slate-750 border-b-slate-350 dark:border-b-slate-950 active:translate-y-[2px] active:border-b-[1.5px] shadow-3xs"
                aria-label="Mes siguiente"
              >
                <ChevronRight size={15} />
              </button>
            ) : (
              <button
                onClick={() => shiftSelectedDate(7)}
                className="p-2 bg-gradient-to-b from-white to-slate-100 dark:from-slate-800 dark:to-slate-850 text-slate-600 dark:text-slate-300 rounded-xl select-none cursor-pointer border-t border-l border-r border-b-[4px] border-slate-200 dark:border-slate-750 border-b-slate-350 dark:border-b-slate-950 active:translate-y-[2px] active:border-b-[1.5px] shadow-3xs"
                aria-label="Semana siguiente"
                title="Semana siguiente"
              >
                <ChevronRight size={15} />
              </button>
            )}
          </div>
        </div>
      </div>

      {viewMode === "month" ? (
        <>
          {/* Weekdays Headers */}
          <div className="grid grid-cols-7 gap-y-1 mb-1.5 text-center text-xs text-emerald-800 dark:text-emerald-400">
            {DAYS_SHORT_ES.map((day, idx) => (
              <div key={idx}>
                {day}
              </div>
            ))}
          </div>

          {/* Days Grid - Beautiful, Clean, Custom styled tiles! */}
          <div className="grid grid-cols-7 gap-1.5 text-center text-sm">
            {gridCells.map((cell, idx) => {
              const { dayNum, dateStr, isCurrentMonth } = cell;
              const dayApps = getAppointmentsForDate(dateStr);
              const isCellSelected = selectedDate === dateStr;
              const isCellToday = isToday(dateStr);
              const holidayName = getHolidayName(dateStr);

              const cellDate = parseLocalDate(dateStr);
              const isSunday = cellDate.getDay() === 0;
              const isSaturday = cellDate.getDay() === 6;
              const isPast = isPastDay(dateStr);

              // Visual theme classes for each tile type
              let cellBgClass = "";
              let cellBorderClass = "";
              let cellTextClass = "";

              if (isCellSelected) {
                if (isCellToday) {
                  // Selected Today: Faded Green with subtle blue focus border
                  cellBgClass = "bg-gradient-to-b from-emerald-100/90 to-emerald-250/70 dark:from-emerald-950/40 dark:to-emerald-900/30";
                  cellBorderClass = "border border-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.25)]";
                  cellTextClass = "text-emerald-900 dark:text-emerald-100 font-normal";
                } else {
                  // Regular Selected: Premium deep blue background, white text
                  cellBgClass = "bg-gradient-to-b from-blue-600 to-blue-700 hover:from-blue-650 hover:to-blue-750";
                  cellBorderClass = "border border-blue-500";
                  cellTextClass = "text-white font-normal";
                }
              } else if (isCellToday) {
                // Today (Not Selected): Beautiful faded green background (verde difuminado)
                cellBgClass = "bg-gradient-to-b from-emerald-50 to-emerald-100/60 dark:from-emerald-950/20 dark:to-emerald-900/10 hover:from-emerald-100 hover:to-emerald-150";
                cellBorderClass = "border border-emerald-200/50 dark:border-emerald-900/30";
                cellTextClass = "text-emerald-700 dark:text-emerald-400 font-normal";
              } else if (!isCurrentMonth) {
                // NOT in the current month - completely faded/diluted (difuminado-elegante)
                if (holidayName || isSunday) {
                  // Sunday or Holiday of another month: faded maroon/red
                  cellBgClass = "bg-[#FFF0F2]/30 dark:bg-red-950/5 select-none";
                  cellBorderClass = "border border-red-100/10 dark:border-red-950/5";
                  cellTextClass = "text-[#800020]/35 dark:text-red-400/30 font-normal";
                } else {
                  // Weekday of another month: faded gray
                  cellBgClass = "bg-gradient-to-b from-slate-50/20 to-slate-100/5 dark:from-slate-900/10 dark:to-slate-950/5 select-none";
                  cellBorderClass = "border border-slate-100/10 dark:border-slate-800/5";
                  cellTextClass = "text-slate-300 dark:text-slate-500 font-normal";
                }
              } else if (holidayName) {
                if (isPast) {
                  // Past Holiday: soft/less intense red/maroon
                  cellBgClass = "bg-red-50/20 dark:bg-red-950/5 hover:bg-red-100/15";
                  cellBorderClass = "border border-red-100/20 dark:border-red-950/10";
                  cellTextClass = "text-[#800020]/60 dark:text-red-400/50 font-normal";
                } else {
                  // Future Holiday: more intense red background with deep granate (maroon) text
                  cellBgClass = "bg-gradient-to-b from-red-50 to-red-100/60 dark:from-red-900/20 dark:to-red-850/10 hover:from-red-100 hover:to-red-150";
                  cellBorderClass = "border border-red-200/50 dark:border-red-950/20";
                  cellTextClass = "text-[#800020] dark:text-red-400 font-normal";
                }
              } else if (isSunday) {
                if (isPast) {
                  // Past Sunday: soft/less intense maroon (since Sundays are also festivos)
                  cellBgClass = "bg-rose-50/20 dark:bg-rose-950/10 hover:bg-rose-100/20";
                  cellBorderClass = "border border-rose-100/20";
                  cellTextClass = "text-[#800020]/60 dark:text-red-400/50 font-normal";
                } else {
                  // Future Sunday: more intense rose background with deep granate text
                  cellBgClass = "bg-gradient-to-b from-rose-100/70 to-rose-200/50 dark:from-rose-900/30 dark:to-rose-850/15 hover:from-rose-200 hover:to-rose-250";
                  cellBorderClass = "border border-rose-200/60 dark:border-rose-950/25";
                  cellTextClass = "text-[#800020] dark:text-red-400 font-normal";
                }
              } else if (isPast) {
                // Past Day: Soft blue background
                cellBgClass = "bg-gradient-to-b from-blue-50/35 to-indigo-50/35 dark:from-sky-950/10 dark:to-blue-950/10 hover:from-blue-50 hover:to-indigo-50";
                cellBorderClass = "border border-blue-50/50 dark:border-blue-950/20";
                cellTextClass = "text-slate-600 dark:text-slate-300 font-normal";
              } else {
                // Future/Other Day (Current Month, Not Selected): Pronounced background to distinguish from past days
                cellBgClass = "bg-gradient-to-b from-blue-100 to-blue-200 dark:from-blue-900 dark:to-blue-950/80 hover:from-blue-200 hover:to-blue-250";
                cellBorderClass = "border border-blue-200/80 dark:border-blue-900/40";
                cellTextClass = "text-blue-900 dark:text-blue-100 font-normal";
              }

              return (
                <button
                  key={idx}
                  id={`cal-day-${dateStr}`}
                  onClick={() => onSelectDate(dateStr)}
                  className={`group relative flex flex-col items-center justify-between p-2 rounded-2xl h-[62px] w-full transition-all duration-75 outline-none cursor-pointer ${cellBgClass} ${cellBorderClass} active:translate-y-[1.5px] overflow-hidden shadow-3xs`}
                >
                  {/* Day Number: Guaranteed 100% Opaque and dark black / white when selected */}
                  <div className="w-full flex items-center justify-between pointer-events-none z-10">
                    <span className={`text-xs ${cellTextClass}`}>
                      {dayNum}
                    </span>
                  </div>

                  <div className="w-full flex justify-end items-center mt-auto pointer-events-none z-10">
                    {dayApps.length === 0 ? null : (
                      <span className={`text-[8.5px] h-4.5 min-w-4.5 px-1 flex items-center justify-center rounded-lg font-bold transition-all duration-300 text-xs ${
                        isCellSelected && !isCellToday
                          ? "bg-white text-blue-600 border border-blue-200 shadow-3xs"
                          : isCellToday
                          ? "bg-emerald-100 text-emerald-900 border border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/50"
                          : "bg-blue-100 text-blue-700 dark:bg-blue-950/80 dark:text-blue-400 border border-blue-200/70 dark:border-blue-900/50"
                      }`}>
                        {dayApps.length}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </>
      ) : (
        /* Weekly View Planner List */
        <div className="space-y-3 mt-2 overflow-y-auto max-h-[420px] pr-1 divide-y divide-slate-100 dark:divide-slate-800/30">
          {weekDaysList.map((wd) => {
            const dayApps = appointments
              .filter((app) => app.date === wd.dateStr)
              .sort((a, b) => (a.time || "").localeCompare(b.time || ""));
            const isSelected = selectedDate === wd.dateStr;
            const isCellToday = isToday(wd.dateStr);
            const isSun = wd.isSunday;
            const holiday = getHolidayName(wd.dateStr);
            const isPast = isPastDay(wd.dateStr);
            const hasApps = dayApps.length > 0;
            let containerClass = "relative py-3 px-3 transition-all rounded-2xl border mb-3 shadow-[0_1px_3px_rgba(0,0,0,0.02)]";
            let wdTitleClass = "";

            if (isSelected) {
              if (isCellToday) {
                // Selected Today
                containerClass += " bg-gradient-to-b from-emerald-50 to-emerald-100/60 dark:from-emerald-950/40 dark:to-emerald-900/20 border-emerald-500 dark:border-emerald-400 ring-2 ring-emerald-500/15";
                wdTitleClass = "text-emerald-700 dark:text-emerald-400 font-normal";
              } else {
                // Selected General
                containerClass += " bg-blue-50/50 dark:bg-blue-950/25 border-blue-500 dark:border-blue-400 ring-1 ring-blue-500/15";
                wdTitleClass = "text-blue-600 dark:text-blue-400 font-normal";
              }
            } else if (isCellToday) {
              // Today (Not Selected): Beautiful faded green background (verde difuminado)
              containerClass += " bg-gradient-to-b from-emerald-50 to-emerald-100/50 dark:from-emerald-950/20 dark:to-emerald-900/10 border-emerald-200/50 dark:border-emerald-800/40 hover:from-emerald-100 hover:to-emerald-150";
              wdTitleClass = "text-emerald-700 dark:text-emerald-400 font-normal";
            } else if (holiday) {
              if (isPast) {
                // Past holidays: soft/less intense red/maroon
                containerClass += " bg-red-50/40 dark:bg-red-950/10 border-red-100/30 dark:border-red-900/10 hover:bg-red-100/15";
                wdTitleClass = "text-[#800020]/60 dark:text-red-400/50 font-normal";
              } else {
                // Future holidays: more intense red/maroon
                containerClass += " bg-gradient-to-b from-red-100 to-red-200 dark:from-red-900/35 dark:to-red-850/15 border-red-200 dark:border-red-900/30 hover:from-red-200 hover:to-red-250";
                wdTitleClass = "text-[#800020] dark:text-red-400 font-normal";
              }
            } else if (isSun) {
              if (isPast) {
                // Past Sunday: soft maroon
                containerClass += " bg-rose-50/20 dark:bg-rose-950/10 border-rose-100/20 hover:bg-rose-100/15";
                wdTitleClass = "text-[#800020]/60 dark:text-red-400/50 font-normal";
              } else {
                // Future Sunday: deep maroon
                containerClass += " bg-gradient-to-b from-rose-100/70 to-rose-200/50 dark:from-rose-900/30 dark:to-rose-850/15 border-rose-200/60 dark:border-rose-900/20 hover:from-rose-200 hover:to-rose-250";
                wdTitleClass = "text-[#800020] dark:text-red-400 font-normal";
              }
            } else if (isPast) {
              // Past day: soft blue background
              containerClass += " bg-gradient-to-b from-blue-50/35 to-indigo-50/35 dark:from-sky-950/10 dark:to-blue-950/10 border-blue-50/50 dark:border-blue-900/20";
              wdTitleClass = "text-slate-600 dark:text-slate-300 font-normal";
            } else {
              // Future/Other days: Pronounced more marked background
              containerClass += " bg-gradient-to-b from-blue-100 to-blue-200 dark:from-blue-900 dark:to-blue-950/80 border-blue-200/80 dark:border-blue-900/30 hover:from-blue-200 hover:to-blue-250";
              wdTitleClass = "text-blue-900 dark:text-blue-100 font-normal";
            }

            return (
              <div
                key={wd.dateStr}
                className={containerClass}
              >
                {/* Day Header Trigger Button */}
                <button
                  type="button"
                  onClick={() => onSelectDate(wd.dateStr)}
                  className="w-full flex items-center justify-between mb-2 text-left hover:bg-slate-100/30 dark:hover:bg-slate-800/20 p-1 rounded-lg transition-colors outline-none cursor-pointer"
                >
                  <div className="flex items-center gap-1.5">
                    <span className={`text-xs ${wdTitleClass}`}>
                      {wd.dayNameFull} {wd.dayNum}
                    </span>
                    {isCellToday && (
                      <span className="px-1.5 py-0.5 rounded-full text-[8.5px] bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 font-normal">
                        HOY 💈
                      </span>
                    )}
                  </div>
                  {isSelected && (
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse block mr-1" />
                  )}
                </button>

                {/* Day Bookings List inside Week View */}
                <div className="space-y-1.5 pl-1.5">
                  {holiday ? (
                    <p className="text-[11px] text-[#800020] dark:text-red-400 font-normal italic py-0.5 flex items-center gap-1.5">
                      <span>Festivo: {holiday}</span>
                    </p>
                  ) : isSun ? (
                    <p className="text-[11px] text-zinc-400 dark:text-zinc-500 font-bold italic py-0.5 flex items-center gap-1.5">
                      <span>💤</span>
                      <span>Cerrado (Descanso)</span>
                    </p>
                  ) : dayApps.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => onSelectDate(wd.dateStr)}
                      className="w-full text-left text-[11px] text-slate-400 dark:text-slate-500 italic py-1 hover:text-slate-650 dark:hover:text-slate-300 transition-colors outline-none cursor-pointer"
                    >
                      ✨ Sin citas programadas (Toca para seleccionar)
                    </button>
                  ) : (
                    <div className="grid gap-1.5">
                      {dayApps.map((app) => {
                        const serviceInfo = SERVICES.find((s) => s.id === app.serviceId);
                        const serviceName = app.customServiceName || serviceInfo?.name || "Servicio General";
                        const serviceColor = serviceInfo?.color || "bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-450";
                        return (
                          <div
                            key={app.id}
                            className="w-full flex items-center justify-between gap-3 bg-blue-50/40 dark:bg-blue-950/20 border-t border-l border-r border-b-[3px] border-blue-200/40 dark:border-blue-900/35 border-b-blue-300 dark:border-b-blue-800/80 rounded-xl p-2 text-[11px] text-left hover:border-b-blue-400 dark:hover:border-b-blue-700 shadow-3xs transition-all pr-3"
                          >
                            {/* Left Side: Clickable to select and edit */}
                            <button
                              type="button"
                              onClick={() => {
                                onSelectDate(wd.dateStr);
                                onEditAppointment?.(app);
                              }}
                              className="flex-1 min-w-0 text-left flex items-center gap-2 cursor-pointer focus:outline-none"
                            >
                              <span className="font-normal text-[12px] font-mono text-black dark:text-white shrink-0 select-none">
                                {convertTo12HourLocal(app.time)}
                              </span>
                              <span className="font-bold text-slate-700 dark:text-slate-200 truncate pl-1 hover:text-blue-600 dark:hover:text-blue-400">
                                {app.clientName}
                              </span>
                            </button>

                            {/* Right Side: Status badges & native action buttons */}
                            <div className="flex items-center gap-2 shrink-0">
                              <span className={`px-1.5 py-0.5 rounded-md text-[8px] font-normal uppercase ${serviceColor}`}>
                                {serviceName}
                              </span>

                              {app.status === "cobrada" ? (
                                <span className="text-[8px] bg-emerald-50 text-emerald-600 dark:bg-emerald-950/35 dark:text-emerald-400 px-1 py-0.5 rounded font-normal tracking-wide">
                                  ✓ COBRADA
                                </span>
                              ) : (
                                <span className="text-[8px] bg-amber-50 text-amber-600 dark:bg-amber-950/20 dark:text-amber-500 px-1 py-0.5 rounded font-normal tracking-wide">
                                  ⏰ PENDIENTE
                                </span>
                              )}

                              {/* Small Action buttons */}
                              <div className="flex items-center gap-1.5 ml-1">
                                <a
                                  href={`tel:${app.phone}`}
                                  className="p-1.5 rounded-lg bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 transition-all cursor-pointer flex items-center justify-center border-t border-l border-r border-b-[3px] border-slate-200 dark:border-slate-700 border-b-slate-400/80 dark:border-b-slate-650/80 active:border-b active:translate-y-[2px] font-normal shadow-3xs"
                                  title={`Llamar a ${app.clientName}`}
                                >
                                  <Phone size={10} className="stroke-[2.2]" />
                                </a>

                                {app.status !== "cobrada" && onChargeAppointment && (
                                  <button
                                    type="button"
                                    onClick={() => onChargeAppointment(app.id)}
                                    className="p-1 rounded-lg bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 border-t border-l border-r border-b-[3px] border-slate-200 dark:border-slate-700 border-b-slate-400/80 dark:border-b-slate-650/80 text-slate-800 dark:text-slate-200 transition-all h-5.5 w-5.5 flex items-center justify-center cursor-pointer font-normal active:border-b active:translate-y-[2px] shadow-3xs"
                                    title="Marcar como cobrada"
                                  >
                                    <Check size={10} className="stroke-[2.2]" />
                                  </button>
                                )}

                                {onDeleteAppointment && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setAppIdToDelete(app.id);
                                    }}
                                    className="p-1 rounded-lg bg-red-50 hover:bg-red-100 dark:bg-red-950/25 dark:hover:bg-red-900/40 border-t border-l border-r border-b-[3px] border-red-200/50 dark:border-red-900/35 border-b-red-400/80 dark:border-b-red-800 text-red-600 dark:text-red-400 transition-all h-5.5 w-5.5 flex items-center justify-center cursor-pointer font-normal active:border-b active:translate-y-[2px] shadow-3xs"
                                    title="Eliminar cita"
                                  >
                                    <Trash2 size={10} className="stroke-[2.2]" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {appIdToDelete && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-950 rounded-3xl p-6 max-w-sm w-full border-t border-l border-r border-b-[5px] border-slate-100 dark:border-slate-900 border-b-slate-350 dark:border-b-slate-800 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex gap-3 items-start">
              <div className="w-12 h-12 rounded-full bg-red-50 dark:bg-red-950/45 flex items-center justify-center text-red-500 shrink-0">
                <Trash2 size={24} className="stroke-[2.5]" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white leading-tight">
                  ¿Cancelar cita?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold mt-1">
                  Esta acción eliminará la cita de la agenda de forma definitiva.
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-350 leading-relaxed font-semibold">
              ¿Estás segura de que deseas cancelar esta cita? Esta acción no se puede deshacer.
            </p>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setAppIdToDelete(null)}
                className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold font-sans cursor-pointer transition-all border-b-[3px] border-b-slate-300 dark:border-b-red-800 border-t border-l border-r border-transparent active:translate-y-[1px] active:border-b"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onDeleteAppointment) {
                    onDeleteAppointment(appIdToDelete);
                  }
                  setAppIdToDelete(null);
                }}
                className="flex-1 py-2.5 bg-gradient-to-b from-red-500 to-red-600 text-white rounded-xl text-xs font-bold font-sans cursor-pointer hover:from-red-550 hover:to-red-650 transition-all border-b-[3px] border-b-red-800 border-t border-l border-r border-red-400 active:translate-y-[1px] active:border-b"
              >
                Sí, cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
