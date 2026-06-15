/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { X, Check, Clock, User, Phone, FileText, Sparkles, Scissors, Smile, Flame, Heart, Paintbrush, Trash2 } from "lucide-react";
import { Service, Stylist, Appointment } from "../types";
import { SERVICES, STYLISTS } from "../data";

interface AppointmentFormProps {
  isOpen: boolean;
  onClose: () => void;
  selectedDate: string;
  selectedTime: string;
  onAddAppointment: (newApp: Omit<Appointment, "id">) => void;
  availableHours: string[];
  editingAppointment?: Appointment | null;
  onUpdateAppointment?: (id: string, updatedApp: Partial<Appointment>) => void;
  onDeleteAppointment?: (id: string) => void;
}

function localConvertTo12Hour(time24: string): string {
  if (!time24) return "";
  const cleaned = time24.trim().toUpperCase();
  if (cleaned.endsWith("AM") || cleaned.endsWith("PM")) {
    return cleaned;
  }
  const parts = cleaned.split(":");
  if (parts.length < 2) return cleaned;
  let hours = parseInt(parts[0], 10);
  const minutes = parts[1];
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12;
  hours = hours ? hours : 12;
  const strHours = String(hours).padStart(2, "0");
  return `${strHours}:${minutes} ${ampm}`;
}

function localConvertTo24Hour(time12: string): string {
  if (!time12) return "";
  const cleaned = time12.trim().toUpperCase();
  if (!cleaned.endsWith("AM") && !cleaned.endsWith("PM")) {
    return cleaned;
  }
  const parts = cleaned.replace(" AM", "AM").replace(" PM", "PM").split(":");
  if (parts.length < 2) return cleaned;
  let hours = parseInt(parts[0], 10);
  const minutesStr = parts[1];
  const minutes = minutesStr.substring(0, 2);
  const ampm = minutesStr.substring(2).toUpperCase();
  if (ampm === "PM" && hours < 12) {
    hours += 12;
  } else if (ampm === "AM" && hours === 12) {
    hours = 0;
  }
  return `${String(hours).padStart(2, "0")}:${minutes}`;
}

export default function AppointmentForm({
  isOpen,
  onClose,
  selectedDate,
  selectedTime,
  onAddAppointment,
  availableHours,
  editingAppointment,
  onUpdateAppointment,
  onDeleteAppointment
}: AppointmentFormProps) {
  const [clientName, setClientName] = useState("");
  const [phone, setPhone] = useState("");
  const [selectedServiceId, setSelectedServiceId] = useState(SERVICES[0].id);
  const [customServiceName, setCustomServiceName] = useState("");
  const [customPrice, setCustomPrice] = useState("");
  const [selectedStylistId] = useState("st-1");
  const [time, setTime] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [localDate, setLocalDate] = useState(selectedDate);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const [selectedHour, setSelectedHour] = useState("09");
  const [selectedMinute, setSelectedMinute] = useState("30");

  const parseHourMin = (timeStr: string) => {
    if (!timeStr) return { hour: "09", min: "30" };
    let hourSelected = "09";
    let minSelected = "30";
    const isPm = timeStr.toUpperCase().includes("PM");
    const isAm = timeStr.toUpperCase().includes("AM");
    const cleanTime = timeStr.replace(/(AM|PM)/gi, "").trim();
    const parts = cleanTime.split(":");
    if (parts.length >= 2) {
      let hr = parseInt(parts[0], 10);
      const mn = parts[1].trim();
      if (isPm && hr < 12) { hr += 12; }
      else if (isAm && hr === 12) { hr = 0; }
      hourSelected = String(hr).padStart(2, '0');
      minSelected = mn.padStart(2, '0');
    }
    return { hour: hourSelected, min: minSelected };
  };

  useEffect(() => {
    setTime(`${selectedHour}:${selectedMinute}`);
  }, [selectedHour, selectedMinute]);

  useEffect(() => {
    if (isOpen) {
      setShowDeleteConfirm(false);
      if (editingAppointment) {
        setClientName(editingAppointment.clientName);
        setPhone(editingAppointment.phone || "");
        setSelectedServiceId(editingAppointment.serviceId || "custom");
        setCustomServiceName(editingAppointment.customServiceName || "");
        setCustomPrice(String(editingAppointment.price || ""));
        setNotes(editingAppointment.notes || "");
        setLocalDate(editingAppointment.date);
        const parsed = parseHourMin(editingAppointment.time);
        setSelectedHour(parsed.hour);
        setSelectedMinute(parsed.min);
        setTime(`${parsed.hour}:${parsed.min}`);
      } else {
        setClientName("");
        setPhone("");
        setSelectedServiceId("custom");
        setCustomServiceName("");
        setCustomPrice("");
        setNotes("");
        setLocalDate(selectedDate);
        if (selectedTime) {
          const parsed = parseHourMin(selectedTime);
          setSelectedHour(parsed.hour);
          setSelectedMinute(parsed.min);
          setTime(`${parsed.hour}:${parsed.min}`);
        }
      }
    }
  }, [isOpen, editingAppointment, selectedDate, selectedTime]);

  if (!isOpen) return null;

  const currentService = SERVICES.find(s => s.id === selectedServiceId) || SERVICES[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!clientName.trim()) { setError("Por favor, introduce el nombre del cliente."); return; }
    if (!phone.trim()) { setError("Por favor, introduce el teléfono de contacto."); return; }
    if (!customServiceName.trim()) { setError("Por favor, introduce el nombre del servicio."); return; }
    if (customPrice.trim() === "") { setError("Por favor, introduce el precio del servicio."); return; }

    const parsedPrice = parseFloat(customPrice) || 0;
    const appointmentFields = {
      clientName: clientName.trim().toUpperCase(),
      phone: phone.trim(),
      serviceId: selectedServiceId,
      customServiceName: customServiceName.trim().toUpperCase(),
      date: localDate,
      time: time,
      durationMin: currentService.durationMin,
      price: parsedPrice,
      stylistID: "st-1",
      notes: notes.trim()
    };

    if (editingAppointment && onUpdateAppointment) {
      onUpdateAppointment(editingAppointment.id, appointmentFields);
    } else {
      onAddAppointment(appointmentFields);
    }

    setClientName("");
    setPhone("");
    setNotes("");
    onClose();
  };

  const handlePresetSelect = (serv: Service) => {
    setSelectedServiceId(serv.id);
    setCustomServiceName(serv.name.toUpperCase());
    setCustomPrice(String(serv.price));
  };

  // Horas en formato 12h AM/PM para el selector
  const HOURS_OPTIONS = [
    { value: "09", label: "09 AM" },
    { value: "10", label: "10 AM" },
    { value: "11", label: "11 AM" },
    { value: "12", label: "12 PM" },
    { value: "13", label: "01 PM" },
    { value: "14", label: "02 PM" },
    { value: "15", label: "03 PM" },
    { value: "16", label: "04 PM" },
    { value: "17", label: "05 PM" },
    { value: "18", label: "06 PM" },
    { value: "19", label: "07 PM" },
    { value: "20", label: "08 PM" },
  ];

  const MINUTES_OPTIONS = ["00", "15", "30", "45"];

  const getServiceIcon = (iconName: string) => {
    switch (iconName) {
      case "Scissors": return <Scissors size={18} />;
      case "Sparkles": return <Sparkles size={18} />;
      case "Smile": return <Smile size={18} />;
      case "Flame": return <Flame size={18} />;
      case "Heart": return <Heart size={18} />;
      default: return <Paintbrush size={18} />;
    }
  };

  return (
    <div className="absolute inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs transition-opacity duration-300">
      <div className="absolute inset-0" onClick={onClose}></div>
      <div className="relative w-full bg-white dark:bg-slate-900 rounded-t-[32px] shadow-2xl max-h-[92%] flex flex-col z-10 border-t border-slate-200/80 dark:border-slate-800/80 transform translate-y-0 transition-transform duration-300">
        
        <div className="w-full flex justify-center py-2.5">
          <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full"></div>
        </div>

        <div className="px-6 pb-2 flex items-center justify-between border-b border-slate-100 dark:border-slate-800/60 pb-3">
          <div>
            <span className="text-[10px] uppercase tracking-widest font-extrabold text-amber-600 dark:text-amber-500 flex items-center gap-1">
              {editingAppointment ? "✏️ MODIFICAR CITA EXISTENTE" : "📞 LLAMADA EN ENTRADA"}
            </span>
            <h3 id="form-heading" className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              {editingAppointment ? "Editar Datos de la Cita" : "Anotar Cita — Peluquería Barrasa"}
            </h3>
          </div>
          <button
            onClick={onClose}
            type="button"
            className="w-7 h-7 bg-gradient-to-b from-slate-50 to-slate-100 dark:from-slate-800 dark:to-slate-850 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-all cursor-pointer border-t border-l border-r border-b-[2px] border-slate-200 dark:border-slate-700 border-b-slate-300 dark:border-b-slate-950 active:border-b active:translate-y-[1px] shadow-3xs"
          >
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="p-3 text-xs bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 rounded-xl border border-red-100 dark:border-red-900/30 font-medium">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 bg-slate-50 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800 text-sm">
            <div>
              <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold block uppercase mb-1 tracking-wider">📅 FECHA DE LA CITA</span>
              <input
                type="date"
                value={localDate}
                onChange={(e) => setLocalDate(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500/20 text-slate-800 dark:text-slate-100 transition-all cursor-pointer"
                required
              />
            </div>
            <div>
              <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold block uppercase mb-1 tracking-wider">⏱ HORA</span>
              <div className="flex items-center gap-1.5 bg-amber-50/50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 px-3 py-2 rounded-xl font-bold font-mono text-xs border border-amber-100/30 dark:border-amber-900/10 justify-center h-[34px]">
                <Clock size={12} />
                <span>{localConvertTo12Hour(time)}</span>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-550 flex items-center gap-1">
              <User size={12} /> NOMBRE DEL CLIENTE *
            </label>
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value.toUpperCase())}
              placeholder="Ej. CARMEN LOGROÑO"
              className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-800 dark:text-slate-100 transition-all font-medium"
              required
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1">
              <Phone size={12} /> TELÉFONO DE CONTACTO *
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Ej. 600 00 00 00"
              className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-800 dark:text-slate-100 transition-all font-medium"
              required
            />
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1">
                💇‍♀️ SERVICIO DE PELUQUERÍA *
              </label>
              <input
                type="text"
                value={customServiceName}
                onChange={(e) => setCustomServiceName(e.target.value.toUpperCase())}
                placeholder="Ej. PEINADO, LAVADO Y CORTE"
                className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-800 dark:text-slate-100 transition-all font-semibold"
                required
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1">
                💶 PRECIO (€) *
              </label>
              <input
                type="number"
                value={customPrice}
                onChange={(e) => setCustomPrice(e.target.value)}
                placeholder="Ej. 18"
                min="0"
                step="any"
                className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-800 dark:text-slate-100 transition-all font-bold font-mono"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1">
              ⏱ HORARIO SOLICITADO *
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold block uppercase mb-1">Hora</span>
                <select
                  value={selectedHour}
                  onChange={(e) => setSelectedHour(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-xl px-3 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500/20 text-slate-800 dark:text-slate-100 transition-all cursor-pointer"
                >
                  {HOURS_OPTIONS.map((h) => (
                    <option key={h.value} value={h.value} className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100">
                      {h.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold block uppercase mb-1">Minuto</span>
                <select
                  value={selectedMinute}
                  onChange={(e) => setSelectedMinute(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-xl px-3 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500/20 text-slate-800 dark:text-slate-100 transition-all cursor-pointer"
                >
                  {MINUTES_OPTIONS.map((m) => (
                    <option key={m} value={m} className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100">
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1">
              <FileText size={12} /> NOTAS O DETALLES DE LA LLAMADA
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Desea tinte raíz, viene recomendada por Isabel..."
              rows={2}
              className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 text-slate-800 dark:text-slate-100 transition-all font-medium resize-none"
            />
          </div>
        </form>

        <div className="p-6 bg-slate-50 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <div className="flex-1 min-w-[70px]">
            <span className="text-[9px] text-slate-400 font-bold block uppercase tracking-wider">PRECIO</span>
            <span className="text-xl font-extrabold text-amber-600 dark:text-amber-500 font-mono">
              {customPrice || "0"}€
            </span>
          </div>
          {editingAppointment && onDeleteAppointment && (
            showDeleteConfirm ? (
              <div className="flex items-center gap-1 bg-red-50/65 dark:bg-red-950/20 border border-red-200/50 p-1.5 rounded-xl animate-in fade-in zoom-in-95 duration-150">
                <span className="text-[10px] font-bold text-red-800 dark:text-red-400 px-1 font-sans">¿Seguro?</span>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteAppointment(editingAppointment.id);
                    onClose();
                  }}
                  className="py-1.5 px-2.5 bg-red-600 text-white text-[11px] font-bold rounded-lg hover:bg-red-700 transition-all cursor-pointer font-sans"
                >
                  Sí, borrar
                </button>
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(false)}
                  className="py-1.5 px-2 bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-[11px] font-bold rounded-lg hover:bg-slate-300 transition-all cursor-pointer font-sans"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                className="py-[11px] px-4 bg-gradient-to-b from-red-50 to-red-100/70 dark:from-red-950/30 dark:to-red-900/10 border-t border-l border-r border-b-[4px] border-red-200/50 dark:border-red-900/20 border-b-red-350 dark:border-b-red-800/80 text-red-600 dark:text-red-400 rounded-xl hover:scale-[1.01] active:translate-y-[2px] active:border-b-[1px] transition-all cursor-pointer flex items-center justify-center animate-in fade-in duration-350"
                title="Cancelar o Eliminar cita"
              >
                <Trash2 size={16} />
              </button>
            )
          )}
          <button
            type="button"
            onClick={handleSubmit}
            className="flex-[2] bg-gradient-to-b from-slate-800 to-slate-900 dark:from-white dark:to-slate-100 hover:from-slate-755 hover:to-slate-855 dark:hover:from-white dark:hover:to-slate-50 text-white dark:text-slate-950 font-bold py-[11px] px-4 rounded-xl flex items-center justify-center gap-2 border-t border-l border-r border-b-[4px] border-slate-705 dark:border-slate-300 border-b-slate-950 dark:border-b-slate-400 active:translate-y-[2px] active:border-b-[1px] transition-all text-sm select-none cursor-pointer"
          >
            <Check size={16} />
            <span>{editingAppointment ? "Guardar" : "Anotar en Agenda"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}