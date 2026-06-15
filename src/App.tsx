/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from "react";
import {
  Scissors,
  Plus,
  Trash2,
  Phone,
  Cloud,
  Check,
  TrendingUp,
  Download,
  Send,
  Users,
  User,
  Search,
  ShoppingBag,
  Mic
} from "lucide-react";
import { Appointment, Sale } from "./types";
import { SERVICES, STYLISTS, INITIAL_APPOINTMENTS, getHolidayName, getTimeSlotsForDate } from "./data";
import IosCalendar from "./components/IosCalendar";
import AppointmentForm from "./components/AppointmentForm";
import SalesTab from "./components/SalesTab";
import { collection, query, onSnapshot, doc, setDoc, deleteDoc } from "firebase/firestore";
import { db, auth, handleFirestoreError, OperationType } from "./firebase";

export function convertTo12Hour(time24: string): string {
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

export function convertTo24Hour(time12: string): string {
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

export function getTodayDateStr(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function App() {
  const [selectedDate, setSelectedDate] = useState(() => getTodayDateStr()); // Default current date: Dynamic today's date
  const [appointments, setAppointments] = useState<Appointment[]>(() => {
    try {
      const saved = localStorage.getItem("barrasa_appointments");
      return saved ? JSON.parse(saved) : INITIAL_APPOINTMENTS;
    } catch {
      return INITIAL_APPOINTMENTS;
    }
  });
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);

  // Synchronize appointments state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem("barrasa_appointments", JSON.stringify(appointments));
    } catch (e) {
      console.warn("Could not save to localStorage Fallback:", e);
    }
  }, [appointments]);

  // Default to actual current local hour/minute
  const getActualCurrentTime12 = () => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    return convertTo12Hour(`${hh}:${mm}`);
  };

  const deletedAppointmentIdsRef = useRef<Set<string>>(new Set());
  const deletedSaleIdsRef = useRef<Set<string>>(new Set());

  const [selectedTimeForNewApp, setSelectedTimeForNewApp] = useState(getActualCurrentTime12());
  const [showConfirmClear, setShowConfirmClear] = useState(false);
  const [clientToDelete, setClientToDelete] = useState<{ name: string; phone: string } | null>(null);
  const [appointmentToDelete, setAppointmentToDelete] = useState<Appointment | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [authLoaded, setAuthLoaded] = useState(false);

  // Accounting and Tabs active states
  const [activeTab, setActiveTab ] = useState<"agenda" | "clientes" | "ventas" | "contabilidad">("agenda");
  const [startDate, setStartDate] = useState("2026-06-01"); // Default range start (June 1st, 2026)
  const [endDate, setEndDate] = useState("2026-06-30"); // Default range end (June 30th, 2026)
  const [managerPhone, setManagerPhone] = useState(""); // Gestor WhatsApp phone
  const [clientSearchQuery, setClientSearchQuery] = useState(""); // Search input for clients
  const [isListeningClientSearch, setIsListeningClientSearch] = useState(false);

  const startClientSearchVoiceInput = () => {
    const SpeechRecognitionAPI = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionAPI) {
      setDownloadToastTitle("Búsqueda por voz");
      setDownloadToastText("La búsqueda por voz no es compatible con el navegador o este entorno iframe.");
      setShowDownloadToast(true);
      setTimeout(() => setShowDownloadToast(false), 5000);
      return;
    }

    if (isListeningClientSearch) {
      setIsListeningClientSearch(false);
      return;
    }

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.lang = "es-ES";
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => {
        setIsListeningClientSearch(true);
      };

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        if (transcript) {
          const cleanedText = transcript.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "").trim();
          setClientSearchQuery(cleanedText);
        }
      };

      recognition.onerror = (event: any) => {
        console.error("Speech recognition error", event.error);
        setIsListeningClientSearch(false);
        if (event.error !== "aborted") {
          setDownloadToastTitle("Error micrófono");
          setDownloadToastText(`Error de micrófono: ${event.error === 'not-allowed' ? 'Permiso de micrófono denegado en el navegador.' : event.error}`);
          setShowDownloadToast(true);
          setTimeout(() => setShowDownloadToast(false), 5000);
        }
      };

      recognition.onend = () => {
        setIsListeningClientSearch(false);
      };

      recognition.start();
    } catch (e) {
      console.error("Speech recognition start failed", e);
      setIsListeningClientSearch(false);
    }
  };

  const [sales, setSales] = useState<Sale[]>(() => {
    try {
      const saved = localStorage.getItem("barrasa_sales");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Synchronize sales state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem("barrasa_sales", JSON.stringify(sales));
    } catch (e) {
      console.warn("Could not save sales to localStorage:", e);
    }
  }, [sales]);

  const [showDownloadToast, setShowDownloadToast] = useState(false);
  const [downloadToastText, setDownloadToastText] = useState("");
  const [downloadToastTitle, setDownloadToastTitle] = useState("¡Cuentas Descargadas!");

  // Automatic Excel CSV download from WhatsApp direct share links
  useEffect(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const csvStrBase64 = urlParams.get("downloadCsv");
      if (csvStrBase64) {
        // Decode safely with support for UTF-8 special characters
        const csvContent = decodeURIComponent(
          Array.prototype.map.call(atob(csvStrBase64), (c) => {
            return "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2);
          }).join("")
        );
        
        // Double check we actually have CSV data
        if (csvContent && csvContent.includes(",")) {
          const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvContent], { 
            type: "text/csv;charset=utf-8;" 
          });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.setAttribute("href", url);
          link.setAttribute("download", `cuentas_peluqueria.csv`);
          link.style.visibility = "hidden";
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(url);

          setDownloadToastText("📊 El archivo cuentas_peluqueria.csv se ha descargado de forma automática en tu dispositivo con éxito.");
          setShowDownloadToast(true);
          setTimeout(() => {
            setShowDownloadToast(false);
          }, 6000);

          // Clear parameters from the address bar quietly
          const cleanUrl = window.location.pathname + window.location.hash;
          window.history.replaceState({}, document.title, cleanUrl);
        }
      }
    } catch (e) {
      console.warn("Failed to auto-decode or download CSV file from URL parameter:", e);
    }
  }, []);

  // Monitor anonymous authentication status with fallback
  useEffect(() => {
    let resolved = false;
    const unsubscribe = auth.onAuthStateChanged((user) => {
      resolved = true;
      setAuthLoaded(true);
    });

    // Fallback: If auth state is slow or blocked (e.g., rigid Safari ITP iframe constraints),
    // force sync anyway to guarantee real-time updates run under unauthenticated rules.
    const fallbackTimer = setTimeout(() => {
      if (!resolved) {
        console.warn("Auth initialization silent or blocked. Activating database synchronization fallback.");
        setAuthLoaded(true);
      }
    }, 1000);

    return () => {
      unsubscribe();
      clearTimeout(fallbackTimer);
    };
  }, []);

  // One-time offline data migration to Firestore
  useEffect(() => {
    if (!authLoaded) return;

    const performMigration = async () => {
      const isMigrated = localStorage.getItem("barrasa_migrated_to_firestore");
      if (isMigrated === "true") return;

      console.log("Iniciando migración única de datos locales a Firestore...");
      try {
        const localAppsSaved = localStorage.getItem("barrasa_appointments");
        if (localAppsSaved) {
          const localApps = JSON.parse(localAppsSaved) as Appointment[];
          if (localApps.length > 0) {
            for (const app of localApps) {
              await setDoc(doc(db, "appointments", app.id), {
                id: app.id,
                clientName: app.clientName || "",
                phone: app.phone || "",
                serviceId: app.serviceId || "custom",
                customServiceName: app.customServiceName || "",
                date: app.date || getTodayDateStr(),
                time: app.time || "09:00",
                durationMin: app.durationMin || 30,
                price: app.price || 0,
                stylistID: app.stylistID || "st-1",
                status: app.status || "pendiente",
                notes: app.notes || ""
              }, { merge: true });
            }
          }
        }

        const localSalesSaved = localStorage.getItem("barrasa_sales");
        if (localSalesSaved) {
          const localSales = JSON.parse(localSalesSaved) as Sale[];
          if (localSales.length > 0) {
            for (const sale of localSales) {
              await setDoc(doc(db, "sales", sale.id), {
                id: sale.id,
                clientName: sale.clientName || "",
                productName: sale.productName || "",
                quantity: sale.quantity || 1,
                price: sale.price || 0,
                total: sale.total || 0,
                date: sale.date || getTodayDateStr(),
                time: sale.time || "12:00"
              }, { merge: true });
            }
          }
        }

        localStorage.setItem("barrasa_migrated_to_firestore", "true");
        console.log("¡Migración a Firestore completada con éxito!");
      } catch (e) {
        console.warn("Error al intentar la migración a la nueva base de datos Firestore:", e);
      }
    };

    performMigration();
  }, [authLoaded]);

  // Subscribe to real-time Firestore database updates with fallback & client state synchronization
  useEffect(() => {
    if (!authLoaded) return;

    setSyncing(true);
    const q = query(collection(db, "appointments"));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: Appointment[] = [];
        snapshot.forEach((docSnapshot) => {
          const data = docSnapshot.data();
          list.push({
            id: docSnapshot.id,
            ...data,
            status: data.status || "pendiente"
          } as Appointment);
        });

        // Directly sync state with real-time Firestore DB snapshot
        setAppointments(list);
        setSyncing(false);
      },
      (error) => {
        console.warn("Firestore listener warning (temporary or offline):", error);
        setSyncing(false);
        try {
          handleFirestoreError(error, OperationType.LIST, "appointments");
        } catch (e) {
          // Logged to console but caught so the app doesn't crash
        }
      }
    );

    return () => unsubscribe();
  }, [authLoaded]);

  // Subscribe to real-time Firestore database updates for sales with client state synchronization
  useEffect(() => {
    if (!authLoaded) return;

    setSyncing(true);
    const qSales = query(collection(db, "sales"));
    const unsubscribeSales = onSnapshot(
      qSales,
      (snapshot) => {
        const list: Sale[] = [];
        snapshot.forEach((docSnapshot) => {
          const data = docSnapshot.data();
          list.push({
            id: docSnapshot.id,
            ...data
          } as Sale);
        });

        // Directly sync state with real-time Firestore DB snapshot
        setSales(list);
        setSyncing(false);
      },
      (error) => {
        console.warn("Firestore sales listener warning (temporary or offline):", error);
        setSyncing(false);
        try {
          handleFirestoreError(error, OperationType.LIST, "sales");
        } catch (e) {
          // Logged to console but caught so the app doesn't crash
        }
      }
    );

    return () => unsubscribeSales();
  }, [authLoaded]);

  // Add a new appointment to Cloud Firestore with default pending status
  const handleAddAppointment = async (newApp: Omit<Appointment, "id">) => {
    setSyncing(true);
    const newId = "app-barrasa-" + Date.now();
    const freshApp: Appointment = {
      ...newApp,
      id: newId,
      status: "pendiente"
    };

    // Optimistic local state update (ensures immediate rendering scroll on any network condition)
    setAppointments((prev) => {
      if (prev.some(app => app.id === newId)) return prev;
      return [...prev, freshApp];
    });

    // Automatically update default hour with current physical time
    setSelectedTimeForNewApp(getActualCurrentTime12());

    try {
      await setDoc(doc(db, "appointments", newId), freshApp);
    } catch (e) {
      console.warn("Temporary offline session synchronization. Appointment registered securely in local memory database.", e);
    } finally {
      setSyncing(false);
    }
  };

  // Update an existing appointment in Cloud Firestore
  const handleUpdateAppointment = async (id: string, updatedFields: Partial<Appointment>) => {
    setSyncing(true);

    // Optimistic local state update
    setAppointments((prev) =>
      prev.map((app) => (app.id === id ? { ...app, ...updatedFields } as Appointment : app))
    );

    try {
      await setDoc(doc(db, "appointments", id), updatedFields, { merge: true });
    } catch (e) {
      console.warn("Temporary offline session synchronization. Appointment modification registered securely in local memory database.", e);
    } finally {
      setSyncing(false);
    }
  };

  // Delete an appointment from Cloud Firestore
  const handleDeleteAppointment = async (id: string) => {
    setSyncing(true);
    deletedAppointmentIdsRef.current.add(id);
    
    // Optimistic local state update
    setAppointments((prev) => prev.filter(app => app.id !== id));

    try {
      await deleteDoc(doc(db, "appointments", id));
    } catch (e) {
      console.warn("Temporary offline session synchronization. Appointment deletion registered securely in local memory database.", e);
    } finally {
      setSyncing(false);
    }
  };

  // Mark appointment as 'cobrada'
  const handleChargeAppointment = async (id: string) => {
    setSyncing(true);

    // Optimistic local state update
    setAppointments((prev) => prev.map(app => app.id === id ? { ...app, status: "cobrada" } : app));

    try {
      await setDoc(doc(db, "appointments", id), { status: "cobrada" }, { merge: true });
    } catch (e) {
      console.warn("Temporary offline session synchronization. Status transition registered securely in local memory database.", e);
    } finally {
      setSyncing(false);
    }
  };

  // Clear all appointments from the remote database
  const handleClearAllAppointments = async () => {
    setSyncing(true);
    const existingApps = [...appointments];

    // Optimistic local state update
    setAppointments([]);
    setShowConfirmClear(false);

    try {
      for (const app of existingApps) {
        await deleteDoc(doc(db, "appointments", app.id));
      }
    } catch (e) {
      console.warn("Temporary offline session or permission warning during complete clearing. Operations registered locally.", e);
    } finally {
      setSyncing(false);
    }
  };

  // Add a new sale to Cloud Firestore
  const handleAddSale = async (newSale: Omit<Sale, "id">) => {
    setSyncing(true);
    const newId = "sale-barrasa-" + Date.now();
    const freshSale: Sale = {
      ...newSale,
      id: newId
    };

    // Optimistic local state update
    setSales((prev) => {
      if (prev.some(s => s.id === newId)) return prev;
      return [...prev, freshSale];
    });

    try {
      await setDoc(doc(db, "sales", newId), freshSale);
    } catch (e) {
      console.warn("Temporary offline session synchronization. Sale registered securely in local memory database.", e);
    } finally {
      setSyncing(false);
    }
  };

  // Delete a sale from Cloud Firestore
  const handleDeleteSale = async (id: string) => {
    setSyncing(true);
    deletedSaleIdsRef.current.add(id);
    
    // Optimistic local state update
    setSales((prev) => prev.filter(s => s.id !== id));

    try {
      await deleteDoc(doc(db, "sales", id));
    } catch (e) {
      console.warn("Temporary offline session synchronization. Sale deletion registered securely in local memory database.", e);
    } finally {
      setSyncing(false);
    }
  };

  // Delete all appointments associated with a specific client by name and phone
  const handleDeleteClient = async (clientName: string, phone: string) => {
    setSyncing(true);
    
    const targetName = (clientName || "").trim().toUpperCase();
    const targetPhone = (phone || "").trim();

    // Find matching apps
    const clientApps = appointments.filter(
      app => ((app.clientName || "").trim().toUpperCase() === targetName) && 
             ((app.phone || "").trim() === targetPhone)
    );

    clientApps.forEach(app => deletedAppointmentIdsRef.current.add(app.id));

    // Optimistic local update
    setAppointments((prev) => prev.filter(
      app => !(((app.clientName || "").trim().toUpperCase() === targetName) && 
               ((app.phone || "").trim() === targetPhone))
    ));

    try {
      for (const app of clientApps) {
        await deleteDoc(doc(db, "appointments", app.id));
      }
    } catch (e) {
      console.warn("Temporary offline session synchronization. Client deletion registered securely in local memory database.", e);
    } finally {
      setSyncing(false);
    }
  };

  // Check week day (0=Sunday, 6=Saturday) with timezone safety
  const getDayOfWeek = (dateStr: string) => {
    const parts = dateStr.split("-");
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      return new Date(year, month, day).getDay();
    }
    return new Date(dateStr).getDay();
  };

  const holidayName = getHolidayName(selectedDate);
  const isSunday = getDayOfWeek(selectedDate) === 0;

  // Generate operating hours in 12-hour AM/PM format based on centralized data
  const getTimelineHours = (dateStr: string): string[] => {
    return getTimeSlotsForDate(dateStr).map(s => convertTo12Hour(s));
  };

  // Clientes List processing: Aggregate unique clients from the appointments list
  const getProcessedClients = () => {
    const clientsMap = new Map<string, { 
      name: string; 
      phone: string; 
      totalAppointments: number; 
      lastVisitDate: string;
      lastServiceId?: string;
    }>();

    appointments.forEach((app) => {
      if (!app.clientName || !app.phone) return;
      const cleanName = app.clientName.trim();
      const cleanPhone = app.phone.trim();
      const key = `${cleanName.toLowerCase()}_${cleanPhone}`;
      
      const existing = clientsMap.get(key);
      if (existing) {
        existing.totalAppointments += 1;
        if (app.date > existing.lastVisitDate) {
          existing.lastVisitDate = app.date;
          existing.lastServiceId = app.serviceId;
        }
      } else {
        clientsMap.set(key, {
          name: cleanName,
          phone: cleanPhone,
          totalAppointments: 1,
          lastVisitDate: app.date,
          lastServiceId: app.serviceId
        });
      }
    });

    const list = Array.from(clientsMap.values());
    
    if (clientSearchQuery.trim()) {
      const q = clientSearchQuery.toLowerCase();
      return list.filter((c) => 
        c.name.toLowerCase().includes(q) || 
        c.phone.includes(q)
      );
    }
    
    return list.sort((a, b) => a.name.localeCompare(b.name));
  };

  const timelineHours = getTimelineHours(selectedDate);

  const isSlotInPast = (slotTime: string, dateStr: string) => {
    const todayStr = getTodayDateStr();
    if (dateStr < todayStr) return true;
    if (dateStr === todayStr) {
      const slot24 = convertTo24Hour(slotTime);
      const [slotHour, slotMin] = slot24.split(":").map(Number);
      
      const now = new Date();
      const currentHour = now.getHours();
      const currentMin = now.getMinutes();
      
      if (currentHour > slotHour || (currentHour === slotHour && currentMin >= slotMin)) {
        return true;
      }
    }
    return false;
  };

  const checkIsPastDay = (dateStr: string) => {
    const todayStr = getTodayDateStr();
    if (dateStr < todayStr) return true;
    if (dateStr === todayStr) {
      const hours = getTimelineHours(todayStr);
      if (hours.length === 0) return true;
      const lastSlot = hours[hours.length - 1]; // e.g., "08:00 PM"
      const last24 = convertTo24Hour(lastSlot);
      const [lastHour, lastMin] = last24.split(":").map(Number);
      
      const now = new Date();
      const currentHour = now.getHours();
      const currentMin = now.getMinutes();
      
      // If we are past the last slot hour or after 8:00 PM (20:00), the workday is completed.
      if (currentHour > lastHour || (currentHour === lastHour && currentMin >= lastMin) || currentHour >= 20) {
        return true;
      }
    }
    return false;
  };

  const isPast = checkIsPastDay(selectedDate);

  // Filter only by selected date as requested
  const appointmentsOnSelectedDay = appointments.filter((app) => {
    return app.date === selectedDate;
  });

  // Calculate quick metrics for the selected day
  const dailyEarnings = appointments.filter(app => app.date === selectedDate).reduce((acc, curr) => acc + curr.price, 0);
  const totalSlotsForDay = timelineHours.length;
  const occupiedSlotsCount = timelineHours.filter(hour => {
    return appointments.some(app => app.date === selectedDate && convertTo12Hour(app.time) === convertTo12Hour(hour));
  }).length;
  const occupancyPercentage = totalSlotsForDay > 0 ? Math.round((occupiedSlotsCount / totalSlotsForDay) * 100) : 0;

  // Render Service Icon helper
  const renderServiceBadge = (app: Appointment) => {
    if (app.customServiceName) {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 bg-amber-500/10 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300 border border-amber-500/20">
          ✂ {app.customServiceName}
        </span>
      );
    }
    const s = SERVICES.find(serv => serv.id === app.serviceId);
    if (!s) return null;
    return (
      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 ${s.color}`}>
        {s.name}
      </span>
    );
  };

  const getServicePrice = (serviceId: string) => {
    return SERVICES.find(s => s.id === serviceId)?.price || 0;
  };

  // Accounting filtered items & metrics logic
  const accountingAppointments = appointments
    .filter(app => app.date >= startDate && app.date <= endDate)
    .sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.time.localeCompare(b.time);
    });

  const rangeEarningsCobrado = accountingAppointments
    .filter(app => app.status === "cobrada")
    .reduce((acc, curr) => acc + curr.price, 0);

  const rangeEarningsPendiente = accountingAppointments
    .filter(app => app.status !== "cobrada")
    .reduce((acc, curr) => acc + curr.price, 0);

  const rangeEarningsTotal = rangeEarningsCobrado + rangeEarningsPendiente;

  // Build and redirect report summaries via WhatsApp, attempting to attach the physical CSV file
  const handleSendCSVWhatsApp = async () => {
    if (accountingAppointments.length === 0) return;

    const headers = ["", "FECHA", "HORA", "CLIENTE", "SERVICIO/TRATAMIENTO", "PRECIO (€)", "ESTADO"];
    const rows = accountingAppointments.map(app => {
      const service = app.customServiceName || (SERVICES.find(s => s.id === app.serviceId)?.name || app.serviceId);
      const statusLabel = app.status === "cobrada" ? "Cobrado" : "Pendiente";
      const formattedDate = app.date.split("-").reverse().join("/");
      const formattedTime = convertTo12Hour(app.time);
      return [
        "", // Column A stays empty
        formattedDate,
        formattedTime,
        app.clientName ? app.clientName.toUpperCase() : "",
        service ? service.toUpperCase() : "",
        app.price.toString(),
        statusLabel
      ];
    });

    // Add empty spacer row and totals aligned to columns E, F, G (Column A empty)
    rows.push(["", "", "", "", "", "", ""]);
    rows.push(["", "", "", "", "TOTAL COBRADO", rangeEarningsCobrado.toString(), "Cobrado"]);
    rows.push(["", "", "", "", "TOTAL PENDIENTE", rangeEarningsPendiente.toString(), "Pendiente"]);
    rows.push(["", "", "", "", "TOTAL ACUMULADO", rangeEarningsTotal.toString(), "Maximo"]);

    const emptyFirstRow = ["", "", "", "", "", "", ""];
    const csvContent = [emptyFirstRow, headers, ...rows]
      .map((row) => row.map((val) => `"${val.replace(/"/g, '""')}"`).join(","))
      .join("\r\n");

    const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvContent], { 
      type: "text/csv;charset=utf-8;" 
    });

    const filename = `cuentas_${startDate.replace(/-/g, "")}_al_${endDate.replace(/-/g, "")}.csv`;
    const file = new File([blob], filename, { type: "text/csv" });

    // Base64 encoding with full UTF-8 support
    const base64Csv = btoa(encodeURIComponent(csvContent).replace(/%([0-9A-F]{2})/g, (match, p1) => {
      return String.fromCharCode(parseInt(p1, 16));
    }));

    // Dynamic direct download link of this exact spreadsheet
    const shareUrl = `${window.location.origin}${window.location.pathname}?downloadCsv=${base64Csv}`;

    // 1. Try to use Web Share API (only works in top-level browser contexts, typical on mobile mobile devices out of iframes)
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: `Cuentas Peluquería`,
          text: `Informe de cuentas del ${startDate.split("-").reverse().join("/")} al ${endDate.split("-").reverse().join("/")}`,
        });
        return;
      } catch (err) {
        console.log("Web Share API falló o fue cancelado. Continuando con enlace directo de descarga.", err);
      }
    }

    // 2. Fallback: Open WhatsApp with the summary and a direct automatic download link (one click for recipient, zero local downloads for sender!)
    let message = `Peluquería Barrasa 💈\n*CUENTAS DE LA AGENDA*\n📅 *Periodo:* ${startDate.split("-").reverse().join("/")} al ${endDate.split("-").reverse().join("/")}\n\n`;
    
    message += `💰 *Total Cobrado:* ${rangeEarningsCobrado}€\n`;
    if (rangeEarningsPendiente > 0) {
      message += `⏳ *Pendiente:* ${rangeEarningsPendiente}€\n`;
      message += `📈 *Acumulado:* ${rangeEarningsTotal}€\n`;
    }
    
    message += `\n📥 *Descargar Archivo Excel (CSV):*\n${shareUrl}\n\n`;
    message += `_(Pulsa el enlace de arriba para abrir la agenda y descargar el archivo de Excel real de estas cuentas automáticamente)_`;

    const encodedText = encodeURIComponent(message);
    const waUrl = `https://api.whatsapp.com/send?text=${encodedText}`;
    
    const waLink = document.createElement("a");
    waLink.setAttribute("href", waUrl);
    waLink.setAttribute("target", "_blank");
    waLink.setAttribute("rel", "noopener noreferrer");
    waLink.style.visibility = "hidden";
    document.body.appendChild(waLink);
    waLink.click();
    document.body.removeChild(waLink);
  };

  // Download the accounting appointments as a physical, real CSV file formatted for Excel
  const handleDownloadCSV = () => {
    if (accountingAppointments.length === 0) return;

    const headers = ["", "FECHA", "HORA", "CLIENTE", "SERVICIO/TRATAMIENTO", "PRECIO (€)", "ESTADO"];
    
    const rows = accountingAppointments.map(app => {
      const service = app.customServiceName || (SERVICES.find(s => s.id === app.serviceId)?.name || app.serviceId);
      const statusLabel = app.status === "cobrada" ? "Cobrado" : "Pendiente";
      const formattedDate = app.date.split("-").reverse().join("/");
      const formattedTime = convertTo12Hour(app.time);
      return [
        "", // Column A stays empty
        formattedDate,
        formattedTime,
        app.clientName ? app.clientName.toUpperCase() : "",
        service ? service.toUpperCase() : "",
        app.price.toString(),
        statusLabel
      ];
    });

    // Add empty spacer row and totals aligned to columns E, F, G (Column A empty)
    rows.push(["", "", "", "", "", "", ""]);
    rows.push(["", "", "", "", "TOTAL COBRADO", rangeEarningsCobrado.toString(), "Cobrado"]);
    rows.push(["", "", "", "", "TOTAL PENDIENTE", rangeEarningsPendiente.toString(), "Pendiente"]);
    rows.push(["", "", "", "", "TOTAL ACUMULADO", rangeEarningsTotal.toString(), "Maximo"]);

    const emptyFirstRow = ["", "", "", "", "", "", ""];
    const csvContent = [emptyFirstRow, headers, ...rows]
      .map((row) => row.map((val) => `"${val.replace(/"/g, '""')}"`).join(","))
      .join("\r\n");

    const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvContent], { 
      type: "text/csv;charset=utf-8;" 
    });
    
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute(
      "download", 
      `cuentas_${startDate.replace(/-/g, "")}_al_${endDate.replace(/-/g, "")}.csv`
    );
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleOpenFormWithSlot = (hourStr: string) => {
    setEditingAppointment(null);
    setSelectedTimeForNewApp(hourStr);
    setIsFormOpen(true);
  };

  // Combine standard and booked hours chronologically
  const getCombinedSlots = () => {
    const isPastDay = checkIsPastDay(selectedDate);
    const appointmentsOnDay = appointments.filter(app => app.date === selectedDate);
    
    // For past days, only return booked appointments (no free slots)
    if (isPastDay) {
      return appointmentsOnDay.map(app => {
        const time24 = convertTo24Hour(app.time);
        const time12 = convertTo12Hour(app.time);
        return {
          key: time24,
          hour12: time12,
          appointment: app
        };
      }).sort((a, b) => a.key.localeCompare(b.key));
    }
    
    const standardSlots = getTimelineHours(selectedDate);
    
    // Key: "HH:MM", Value: { hour12: string, appointment?: Appointment }
    const combinedMap = new Map<string, { hour12: string; appointment?: Appointment }>();
    
    // Add all standard slots
    standardSlots.forEach(slot => {
      combinedMap.set(convertTo24Hour(slot), { hour12: slot });
    });
    
    // Add actual booked appointments (including custom hours like 09:15 AM)
    appointmentsOnDay.forEach(app => {
      const time24 = convertTo24Hour(app.time);
      const time12 = convertTo12Hour(app.time);
      combinedMap.set(time24, {
        hour12: time12,
        appointment: app
      });
    });
    
    // Sort keys chronologically
    const sortedKeys = Array.from(combinedMap.keys()).sort();
    return sortedKeys.map(key => {
      const item = combinedMap.get(key)!;
      return {
        key,
        hour12: item.hour12,
        appointment: item.appointment
      };
    });
  };

  const handleSelectDateFromCalendar = (dateStr: string) => {
    if (selectedDate === dateStr) {
      // Direct booking when double-clicking/tapping the selected day
      const isSun = getDayOfWeek(dateStr) === 0;
      const isFestivo = getHolidayName(dateStr) !== null;
      if (!isSun && !isFestivo) {
        const dayHours = getTimelineHours(dateStr).filter(h => !isSlotInPast(h, dateStr));
        const appointmentsOnDay = appointments.filter(app => app.date === dateStr);
        const bookedHours = appointmentsOnDay.map(app => convertTo12Hour(app.time));
        const firstAvailable = dayHours.find(h => !bookedHours.includes(convertTo12Hour(h))) || dayHours[0];
        
        if (firstAvailable) {
          setEditingAppointment(null);
          setSelectedTimeForNewApp(firstAvailable);
          setIsFormOpen(true);
        } else if (dayHours.length > 0) {
          setEditingAppointment(null);
          setSelectedTimeForNewApp(dayHours[0]);
          setIsFormOpen(true);
        }
      }
    } else {
      setSelectedDate(dateStr);
    }
  };

  return (
    <div id="main-root-container" className="min-h-screen bg-slate-100 dark:bg-slate-950 flex justify-center transition-colors duration-300 relative">
      
      {/* Floating success toast for direct WhatsApp file downloads */}
      {showDownloadToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[90%] max-w-sm bg-slate-900 border border-slate-750 text-white font-semibold text-xs leading-relaxed p-4 rounded-3xl shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-top-4 duration-300">
          <span className="text-lg select-none">
            {downloadToastTitle.toLowerCase().includes("micrófono") || downloadToastTitle.toLowerCase().includes("voz") ? "🎙️" : "📊"}
          </span>
          <div className="flex-1 text-left">
            <p className="font-extrabold text-[10px] uppercase tracking-wider text-slate-450 dark:text-slate-400 mb-0.5">{downloadToastTitle}</p>
            <p className="text-white font-normal leading-normal">{downloadToastText}</p>
          </div>
          <button 
            onClick={() => setShowDownloadToast(false)} 
            className="text-white hover:text-rose-200 font-extrabold px-2.5 py-1.5 rounded-xl text-[10px] uppercase bg-white/10 hover:bg-white/25 select-none cursor-pointer transition-all active:scale-95 shrink-0"
          >
            OK
          </button>
        </div>
      )}

      <div className="w-full max-w-4xl min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col shadow-xl relative border-x border-slate-200/50 dark:border-slate-800/80">
        <div className="h-full flex flex-col text-slate-800 dark:text-slate-200 flex-1 overflow-y-auto font-sans">
          
          {/* Native Apple Top Nav header */}
          <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md px-5 py-3 border-b border-slate-200/60 flex items-center justify-between">
            <div>
              <h1 className="text-xl font-normal text-slate-900 flex items-center gap-2 leading-none">
                <span>Peluquería Barrasa</span>
                <div className="w-[26px] h-[26px] rounded-[22%] bg-gradient-to-br from-rose-800 to-rose-950 text-white flex items-center justify-center shadow-xs border border-rose-955/20 select-none shrink-0">
                  <Scissors size={14} className="stroke-[2.5]" />
                </div>
              </h1>
            </div>

            {/* iCloud Sync feedback - Green when synced, Gray when syncing */}
            <div className="flex items-center">
              <div
                title={syncing ? "Sincronizando con iCloud..." : "Sincronizado con iCloud"}
                className="p-1"
              >
                <Cloud
                  size={22}
                  className={`transition-colors duration-300 ${
                    syncing ? "text-slate-400 animate-pulse" : "text-emerald-500"
                  }`}
                />
              </div>
            </div>
          </header>

          {/* iPad & iOS Navigation Tab Bar */}
          <div className="sticky top-[57px] z-10 bg-white border-b border-slate-200/50 px-5 py-2 flex gap-4 text-xs font-bold shadow-xs items-center">
            <button
              onClick={() => setActiveTab("agenda")}
              className={`pb-1.5 pt-1 border-b-2 px-2 flex items-center justify-center transition-all cursor-pointer ${
                activeTab === "agenda"
                  ? "border-rose-900 text-rose-900"
                  : "border-transparent text-slate-400 hover:text-slate-700"
              }`}
              title="Calendario y Agenda"
            >
              <div className={`relative w-6 h-6 rounded-[22%] shadow-2xs border overflow-hidden flex flex-col items-center justify-between font-sans transition-all ${
                activeTab === "agenda"
                  ? "border-slate-300 dark:border-slate-700 bg-white"
                  : "border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70"
              }`}>
                <div className="w-full bg-red-500 h-1.5 shrink-0"></div>
                <span className={`text-[10px] font-black leading-none pb-0.5 font-sans ${
                  activeTab === "agenda"
                    ? "text-slate-800"
                    : "text-slate-500 dark:text-slate-400"
                }`}>
                  {selectedDate ? selectedDate.split("-")[2] : "12"}
                </span>
              </div>
            </button>
            <button
              onClick={() => setActiveTab("clientes")}
              className={`pb-1.5 pt-1 border-b-2 px-2 flex items-center justify-center transition-all cursor-pointer ${
                activeTab === "clientes"
                  ? "border-rose-900 text-rose-900"
                  : "border-transparent text-slate-400 hover:text-slate-700"
              }`}
              title="Lista de Clientes"
            >
              <Users size={20} className="stroke-[2.5]" />
            </button>
            <button
              onClick={() => setActiveTab("ventas")}
              className={`pb-1.5 pt-1 border-b-2 px-2 flex items-center justify-center transition-all cursor-pointer ${
                activeTab === "ventas"
                  ? "border-rose-900 text-rose-900"
                  : "border-transparent text-slate-400 hover:text-slate-700"
              }`}
              title="Ventas de Productos"
            >
              <ShoppingBag size={20} className="stroke-[2.5]" />
            </button>
            <button
              onClick={() => setActiveTab("contabilidad")}
              className={`pb-1.5 pt-1 border-b-2 px-2 flex items-center justify-center transition-all cursor-pointer ${
                activeTab === "contabilidad"
                  ? "border-rose-900 text-rose-900"
                  : "border-transparent text-slate-400 hover:text-slate-700"
              }`}
              title="Contabilidad y Cuentas"
            >
              <TrendingUp size={20} className="stroke-[2.5]" />
            </button>

          </div>

          {/* Main App content layout */}
          <main className="flex-1 p-4 space-y-4">
            
            {activeTab === "agenda" && (
              <>
                {/* The Apple interactive calendar component */}
                <IosCalendar
                  selectedDate={selectedDate}
                  onSelectDate={handleSelectDateFromCalendar}
                  appointments={appointments}
                  onEditAppointment={(app) => {
                    setSelectedTimeForNewApp(convertTo12Hour(app.time));
                    setEditingAppointment(app);
                    setIsFormOpen(true);
                  }}
                  onChargeAppointment={handleChargeAppointment}
                  onDeleteAppointment={handleDeleteAppointment}
                />
              </>
            )}

        {activeTab === "agenda" && (
          <div id="agenda-vertical-slots" className="space-y-3 font-sans">
              <div className="flex items-center justify-between border-b border-slate-200/40 dark:border-slate-800/40 pb-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs uppercase font-extrabold tracking-widest text-slate-400 dark:text-slate-500 flex items-center gap-1">
                    <Scissors size={13} className="text-slate-400" />
                    <span>Agenda: {selectedDate.split("-").reverse().join("/")}</span>
                  </h3>
                </div>
                {holidayName ? (
                  <span className="text-[10px] text-red-500 font-extrabold bg-red-50 dark:bg-red-950/30 px-2 py-0.5 rounded-full select-none">
                     Logroño Festivo
                  </span>
                ) : isSunday ? (
                  <span className="text-[10px] text-zinc-400 font-extrabold bg-zinc-100 dark:bg-zinc-850 px-2 py-0.5 rounded-full select-none">
                     Fin de Semana
                  </span>
                ) : null}
              </div>

              {/* HOLIDAY STATE VIEW */}
              {holidayName ? (
                <div className="bg-red-50/50 dark:bg-red-950/10 border border-red-200/30 dark:border-red-900/20 rounded-3xl p-8 text-center space-y-3">
                  <span className="text-4xl block select-none">🎉</span>
                  <h4 className="font-extrabold text-red-800 dark:text-red-400 text-sm">Cerrado por Festivo Oficial</h4>
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {holidayName}
                  </p>
                </div>
              ) : isSunday ? (
                /* Closed Sunday message card */
                <div className="bg-zinc-50 dark:bg-slate-900/40 border border-zinc-200/40 dark:border-slate-800/80 rounded-3xl p-8 text-center space-y-3">
                  <span className="text-4xl block select-none">💤</span>
                  <h4 className="font-bold text-slate-600 dark:text-slate-400 text-sm">Cerrado (Domingo)</h4>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 max-w-xs mx-auto leading-relaxed">
                    Permandecemos cerrados el domingo por descanso del personal de Peluquería Barrasa. Haz clic en el calendario para seleccionar otro día.
                  </p>
                </div>
              ) : (
                /* Bookings & Free slots container */
                <div className="space-y-4">
                  
                  <div className="bg-white dark:bg-slate-900 border border-slate-200/50 dark:border-slate-800/80 rounded-3xl p-4 shadow-xs space-y-3">
                    <h4 className="text-[10px] uppercase font-bold tracking-wider text-slate-400 dark:text-slate-500 text-center border-b border-slate-100 dark:border-slate-800/60 pb-1.5">
                      Agenda de la Jornada
                    </h4>
                    
                    <div className="grid grid-cols-1 gap-2">
                      {(() => {
                         const combinedSlots = getCombinedSlots();
                         const isPastDay = checkIsPastDay(selectedDate);
                         
                         if (combinedSlots.length === 0) {
                           return (
                             <p className="text-xs text-slate-400 dark:text-slate-500 italic text-center py-4">
                               {isPastDay ? "Sin citas registradas este día" : "No hay horas disponibles para hoy"}
                             </p>
                           );
                         }
                        
                        return combinedSlots.map(({ key, hour12, appointment }) => {
                          if (appointment) {
                            return (
                              <div
                                key={key}
                                id={`app-card-${appointment.id}`}
                                onClick={() => {
                                  setEditingAppointment(appointment);
                                  setSelectedTimeForNewApp(convertTo12Hour(appointment.time));
                                  setIsFormOpen(true);
                                }}
                                className="bg-gradient-to-b from-blue-50/50 to-blue-100/30 dark:from-blue-950/25 dark:to-blue-950/5 border-t border-l border-r border-b-[4px] border-blue-200/50 dark:border-blue-900/30 border-b-blue-300/80 dark:border-b-blue-800/80 rounded-2xl p-4 flex flex-col gap-3 transition-all hover:border-b-blue-400/80 dark:hover:border-b-blue-750 cursor-pointer active:translate-y-[2px] active:border-b-[2px] active:shadow-xs select-none group"
                              >
                                {/* Main details section */}
                                <div className="flex items-start justify-between gap-3 w-full">
                                  {/* Left part: slot hour time of booking and client details */}
                                  <div className="min-w-0 flex items-start gap-3 flex-1">
                                    {(() => {
                                      const [timeVal, amPmVal] = hour12.split(" ");
                                      return (
                                        <div className="w-16 h-11 rounded-xl bg-blue-100/70 dark:bg-blue-950/45 text-blue-700 dark:text-blue-350 flex flex-col items-center justify-center font-normal leading-none shrink-0 select-none group-hover:scale-105 transition-transform border border-blue-200/30 dark:border-blue-900/20 shadow-3xs">
                                          <span className="text-xs font-normal tracking-tight">{timeVal}</span>
                                          {amPmVal && (
                                            <span className="text-[8px] font-normal text-blue-500/80 dark:text-blue-400/80 uppercase mt-0.5">
                                              {amPmVal}
                                            </span>
                                          )}
                                        </div>
                                      );
                                    })()}
                                    
                                    {/* Client details - name and phone in non-wrapping layout */}
                                    <div className="min-w-0 flex-1">
                                      <p className="font-bold text-sm text-slate-900 dark:text-slate-50 truncate">
                                        {appointment.clientName}
                                      </p>
                                      <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold mt-1 flex items-center gap-1.5 whitespace-nowrap">
                                        <Phone size={11} className="stroke-[2.5] text-slate-400 shrink-0" />
                                        <span className="truncate">{appointment.phone}</span>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Right part: price and payment status indicator */}
                                  <div className="text-right shrink-0 flex flex-col items-end justify-start min-h-[44px]">
                                    <span className="text-xs font-semibold text-slate-950 dark:text-slate-50 bg-slate-100 dark:bg-slate-800/60 px-2 py-0.5 rounded-lg font-mono border border-slate-200/30 dark:border-slate-700/30 shadow-3xs">
                                      {appointment.price}€
                                    </span>
                                    <div className="mt-1.5">
                                      {appointment.status === "cobrada" ? (
                                        <span className="text-[8px] uppercase tracking-wider font-extrabold text-rose-900 dark:text-rose-450 bg-rose-50 dark:bg-rose-950/30 px-1.5 py-0.5 rounded select-none shadow-3xs">
                                          ✔ Cobrada
                                        </span>
                                      ) : (
                                        <span className="text-[8px] uppercase tracking-wider font-extrabold text-amber-600 dark:text-amber-500 bg-amber-50 dark:bg-amber-950/20 px-1.5 py-0.5 rounded select-none shadow-3xs">
                                          ⏰ Pendiente
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                {/* Custom notes box if available */}
                                {appointment.notes && (
                                  <p className="text-[10px] text-slate-400 font-medium italic bg-slate-50 dark:bg-slate-950/40 p-2 rounded-xl border border-slate-100/60 dark:border-slate-800/60 leading-relaxed w-full">
                                    &ldquo;{appointment.notes}&rdquo;
                                  </p>
                                )}

                                {/* Bottom Row: Service Badge on left, smaller and separated buttons on right */}
                                <div className="flex items-center justify-between gap-3 w-full pt-1.5 border-t border-slate-150/50 dark:border-slate-800/40 mt-1">
                                  <div className="flex items-center gap-1.5 min-w-0 shrink-0">
                                    {renderServiceBadge(appointment)}
                                  </div>

                                  <div className="flex items-center gap-3 shrink-0">
                                    <a
                                      href={`tel:${appointment.phone}`}
                                      id={`call-btn-${appointment.id}`}
                                      onClick={(e) => e.stopPropagation()}
                                      className="py-1 px-2.5 bg-gradient-to-b from-white to-slate-100 dark:from-slate-900 dark:to-slate-950 hover:from-slate-50 hover:to-slate-150 text-slate-900 dark:text-slate-100 font-normal rounded-lg transition-all cursor-pointer flex items-center gap-1 text-[10px] uppercase tracking-wider select-none border-t border-l border-r border-b-[3px] border-slate-200 dark:border-slate-700 border-b-slate-400/80 dark:border-b-slate-600/80 active:border-b active:translate-y-[2px] shadow-3xs"
                                      title={`Llamar por teléfono a ${appointment.clientName}`}
                                    >
                                      <Phone size={10} className="stroke-[2.5]" />
                                      <span>Llamar</span>
                                    </a>

                                    {appointment.status !== "cobrada" && (
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleChargeAppointment(appointment.id);
                                        }}
                                        className="py-1 px-2.5 bg-gradient-to-b from-white to-slate-100 dark:from-slate-900 dark:to-slate-950 hover:from-slate-50 hover:to-slate-150 text-slate-900 dark:text-slate-100 font-normal rounded-lg transition-all flex items-center gap-1 cursor-pointer text-[10px] uppercase tracking-wider border-t border-l border-r border-b-[3px] border-slate-200 dark:border-slate-700 border-b-slate-400/80 dark:border-b-slate-600/80 active:border-b active:translate-y-[2px] shadow-3xs"
                                        title="Marcar cita como cobrada"
                                      >
                                        <Check size={10} className="stroke-[2.5]" />
                                        <span>Cobrar</span>
                                      </button>
                                    )}

                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setAppointmentToDelete(appointment);
                                      }}
                                      className="py-1 px-2 bg-gradient-to-b from-red-50 to-red-100/60 dark:from-red-950/30 dark:to-red-900/10 text-rose-800 hover:text-rose-900 rounded-lg transition-all flex items-center justify-center cursor-pointer border-t border-l border-r border-b-[3px] border-rose-150 dark:border-rose-955 border-b-rose-250 dark:border-b-rose-900 active:border-b active:translate-y-[2px] shadow-3xs h-[23px] w-[28px]"
                                      title="Eliminar cita/cliente"
                                    >
                                      <Trash2 size={11} className="stroke-[2.5]" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          } else {
                            // Slot is free - Single column "una sola línea"
                            const time24ForSlot = convertTo24Hour(hour12);
                            const isGreenRange = time24ForSlot >= "16:30" && time24ForSlot <= "20:00";
                            return (
                              <button
                                key={key}
                                type="button"
                                disabled={isPast}
                                onClick={isPast ? undefined : () => handleOpenFormWithSlot(hour12)}
                                className={`w-full py-3 px-4 text-sm font-normal transition-all duration-100 rounded-xl font-mono flex items-center justify-between select-none ${
                                  isPast
                                    ? "bg-slate-50/40 dark:bg-slate-900/20 border border-slate-200/35 dark:border-slate-800/40 text-slate-350 dark:text-slate-600 cursor-not-allowed"
                                    : isGreenRange
                                      ? "bg-gradient-to-b from-emerald-50/70 to-emerald-100/40 hover:from-emerald-100/60 hover:to-emerald-200/50 hover:scale-[1.005] border-t border-l border-r border-b-[4px] border-emerald-150/70 dark:border-emerald-900/30 border-b-emerald-400 dark:border-b-emerald-800/80 text-emerald-800 dark:text-emerald-300 cursor-pointer active:border-b active:translate-y-[3px]"
                                      : "bg-gradient-to-b from-orange-50/60 to-orange-100/30 hover:from-orange-100/40 hover:to-orange-200/20 hover:scale-[1.005] border-t border-l border-r border-b-[4px] border-orange-150/75 dark:border-orange-900/20 border-b-orange-400/80 dark:border-b-orange-850/80 text-orange-800 dark:text-orange-400 cursor-pointer active:border-b active:translate-y-[3px]"
                                } shadow-2xs`}
                              >
                                <span>{hour12}</span>
                                <span className={`text-[11px] font-medium tracking-widest uppercase px-2 py-0.5 rounded-lg ${
                                  isPast
                                    ? "bg-slate-100 dark:bg-slate-800/40 text-slate-400 dark:text-slate-650"
                                    : isGreenRange
                                      ? "bg-emerald-100/80 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400"
                                      : "bg-orange-100/60 dark:bg-orange-950/20 text-orange-700 dark:text-orange-450"
                                }`}>
                                  Libre
                                </span>
                              </button>
                            );
                          }
                        });
                      })()}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === "clientes" && (
            <div id="clientes-tab-view" className="space-y-4 animate-in fade-in duration-300">
              {/* Search Bar */}
              <div className="relative">
                <Search size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  type="search"
                  value={clientSearchQuery}
                  onChange={(e) => setClientSearchQuery(e.target.value)}
                  placeholder="Buscar cliente por nombre o teléfono..."
                  className="w-full pl-12 pr-10 py-2.5 bg-white dark:bg-slate-900 border border-slate-250 dark:border-slate-800/80 rounded-2xl text-xs placeholder-slate-400 dark:placeholder-slate-550 focus:outline-none focus:border-rose-900 dark:focus:border-rose-700 focus:ring-1 focus:ring-rose-900 dark:focus:ring-rose-750 transition-all font-medium text-slate-800 dark:text-slate-100 shadow-sm"
                />
                <button
                  type="button"
                  onClick={startClientSearchVoiceInput}
                  title="Buscar por voz (micrófono)"
                  className={`absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-xl transition-all duration-300 flex items-center justify-center cursor-pointer select-none active:scale-95 ${
                    isListeningClientSearch
                      ? "bg-red-500 text-white animate-pulse shadow-md shadow-red-500/25"
                      : "text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-300"
                  }`}
                >
                  <Mic size={18} className={isListeningClientSearch ? "stroke-[2.5]" : "stroke-[2]"} />
                </button>
              </div>

              {/* Clients List */}
              <div className="space-y-3.5 max-h-[550px] overflow-y-auto pr-1 py-1">
                {(() => {
                  const filteredClients = getProcessedClients();
                  
                  if (filteredClients.length === 0) {
                    return (
                      <div className="bg-white dark:bg-slate-900 border border-slate-200/50 dark:border-slate-800 rounded-3xl p-8 text-center space-y-2">
                        <span className="text-2xl block">🔍</span>
                        <p className="text-xs font-bold text-slate-600 dark:text-slate-350">
                          {clientSearchQuery.trim() 
                            ? "No se encontraron clientes para esa búsqueda" 
                            : "Aún no hay clientes registrados en el sistema"}
                        </p>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500">
                          {clientSearchQuery.trim()
                            ? "Comprueba si hay algún error de escritura o busca con otro término."
                            : "Las citas que registres en la agenda se añadirán aquí automáticamente."}
                        </p>
                      </div>
                    );
                  }

                  return filteredClients.map((client) => {
                    const lastService = SERVICES.find(s => s.id === client.lastServiceId);
                    
                    return (
                      <div
                        key={`${client.name}_${client.phone}`}
                        className="bg-emerald-50/45 dark:bg-emerald-950/15 border-t border-l border-emerald-100/60 dark:border-emerald-800/20 border-b-[4px] border-r-[2px] border-b-emerald-300 border-r-emerald-200/90 dark:border-b-emerald-800/90 dark:border-r-emerald-850 rounded-2xl p-4 shadow-[4px_4px_8px_rgba(0,0,0,0.03),0_6px_10px_-2px_rgba(16,185,129,0.05)] flex items-center justify-between gap-3 transition-all hover:bg-emerald-100/30 dark:hover:bg-emerald-950/20 hover:-translate-y-0.5 hover:shadow-[6px_6px_12px_rgba(0,0,0,0.05),0_8px_14px_-2px_rgba(16,185,129,0.07)] hover:border-b-[5px] hover:border-b-emerald-400 hover:border-r-emerald-300 dark:hover:border-b-emerald-700 active:translate-y-[1px] active:border-b-[2px] relative"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {/* Green Call Button on the Left instead of old Avatar circle */}
                          <div className="shrink-0">
                            <a
                              href={`tel:${client.phone}`}
                              className="flex items-center justify-center w-10 h-10 bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-550 hover:to-emerald-650 text-white rounded-full transition-all cursor-pointer border-t border-l border-r border-b-[3px] border-emerald-400 border-b-emerald-800 active:border-b active:translate-y-[1px] shadow-3xs"
                              title={`Llamar a ${client.name}`}
                            >
                              <Phone size={16} className="stroke-[2.5] fill-white/10" />
                            </a>
                          </div>
                          
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap min-w-0">
                              <h4 className="font-bold text-sm text-emerald-900 dark:text-emerald-300 truncate">
                                {client.name}
                              </h4>
                              
                              <div className="flex items-center gap-1.5 flex-wrap text-[9px] font-medium text-slate-500 dark:text-slate-400">
                                <span className="bg-emerald-100/60 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 px-1.5 py-0.5 rounded font-bold">
                                  {client.totalAppointments} {client.totalAppointments === 1 ? "cita" : "citas"}
                                </span>
                                <span className="text-emerald-400/40 dark:text-emerald-800/40">•</span>
                                <span className="text-slate-600 dark:text-slate-400 font-semibold">
                                  Última: {client.lastVisitDate.split("-").reverse().join("/")}
                                </span>
                                {lastService && (
                                  <>
                                    <span className="text-emerald-400/40 dark:text-emerald-800/40">•</span>
                                    <span className={`px-1.5 py-0.5 rounded text-[8px] font-bold uppercase ${lastService.color}`}>
                                      {lastService.name}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                            
                            <p className="text-[11px] font-mono font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-1 whitespace-nowrap truncate">
                              <Phone size={10} className="stroke-[2.5] shrink-0" />
                              <span className="truncate">{client.phone}</span>
                            </p>
                          </div>
                        </div>

                        {/* Red Trash Button on the Right */}
                        <div className="shrink-0">
                          <button
                            type="button"
                            onClick={() => setClientToDelete({ name: client.name, phone: client.phone })}
                            className="flex items-center justify-center w-10 h-10 bg-gradient-to-b from-red-50 to-red-100/60 dark:from-red-950/30 dark:to-red-900/10 text-rose-800 hover:text-rose-900 rounded-full transition-all cursor-pointer border-t border-l border-r border-b-[3px] border-rose-150 dark:border-rose-955 border-b-rose-250 dark:border-b-rose-900 active:border-b active:translate-y-[1px] shadow-3xs"
                            title={`Eliminar cliente ${client.name}`}
                          >
                            <Trash2 size={16} className="stroke-[2.5]" />
                          </button>
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          )}

          {activeTab === "ventas" && (
            <SalesTab
              sales={sales}
              appointments={appointments}
              onAddSale={handleAddSale}
              onDeleteSale={handleDeleteSale}
              selectedDate={selectedDate}
            />
          )}

          {activeTab === "contabilidad" && (
            <div id="accounting-tab-view" className="space-y-4 animate-in fade-in duration-300">
              
              {/* Range inputs selection card */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200/50 dark:border-slate-800 rounded-3xl p-4 shadow-xs space-y-3">
                <h3 className="text-xs uppercase font-extrabold tracking-widest text-slate-400 dark:text-slate-500">
                  Rango de Fechas
                </h3>
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="grid grid-cols-2 gap-3 flex-1 w-full">
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500">Desde</label>
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="w-full mt-1 bg-slate-50 dark:bg-slate-800 border border-slate-200/50 dark:border-slate-700/60 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-amber-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500">Hasta</label>
                      <input
                        type="date"
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        className="w-full mt-1 bg-slate-50 dark:bg-slate-800 border border-slate-200/50 dark:border-slate-700/60 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-amber-500"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end items-end gap-2 w-full sm:w-auto pt-1 sm:pt-0">
                    <button
                      onClick={handleDownloadCSV}
                      disabled={accountingAppointments.length === 0}
                      className="px-3 h-8 bg-gradient-to-b from-blue-500 to-blue-600 hover:from-blue-550 hover:to-blue-650 text-white text-[10px] uppercase tracking-wider font-extrabold rounded-lg flex items-center justify-center gap-1.5 transition-all disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer border-t border-l border-r border-b-[2.5px] border-blue-400 border-b-blue-800 active:border-b active:translate-y-[1.5px] disabled:border-b-0 shadow-3xs"
                      title="Descargar archivo CSV"
                    >
                      <Download size={11} strokeWidth={2.5} />
                      <span>CSV</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Financial Metrics Summary for the selected range */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200/50 dark:border-slate-800 px-4 py-2.5 rounded-2xl flex items-center justify-between text-xs shadow-3xs">
                <div className="flex items-center gap-2">
                  <span className="text-[9px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-widest block font-sans">TOTAL COBRADO</span>
                  <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 font-mono">
                    {rangeEarningsCobrado}€
                  </span>
                </div>
                <span className="text-[9px] text-slate-400 dark:text-slate-500 font-sans font-bold bg-slate-50 dark:bg-slate-950/20 px-2 py-0.5 rounded-md">
                  {accountingAppointments.filter(app => app.status === "cobrada").length}/{accountingAppointments.length} Citas Cobradas
                </span>
              </div>


              {/* Excel Spreadsheet Live Preview Table */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200/50 dark:border-slate-800 rounded-3xl shadow-xs overflow-hidden">

                {accountingAppointments.length === 0 ? (
                  <div className="p-8 text-center text-slate-400 bg-slate-50/50 dark:bg-slate-900/40">
                    <p className="text-xs font-semibold">No hay citas en este rango de fechas</p>
                    <p className="text-[10px] text-slate-400 mt-1">Cambia los filtros superiores para cargar transacciones</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto font-sans">
                    <table className="w-full min-w-[550px] text-left text-xs border-collapse border border-slate-200 dark:border-slate-800">
                      <thead>
                        <tr className="bg-[#E2EFDA] text-slate-800 text-[10px] uppercase font-bold tracking-wider">
                          <th className="p-2 border border-slate-200 dark:border-slate-800 pl-4 font-normal">Fecha</th>
                          <th className="p-2 border border-slate-200 dark:border-slate-800 font-normal">Hora</th>
                          <th className="p-2 border border-slate-200 dark:border-slate-800 font-normal">Cliente</th>
                          <th className="p-2 border border-slate-200 dark:border-slate-800 font-normal">Servicio/Tratamiento</th>
                          <th className="p-2 border border-slate-200 dark:border-slate-800 font-normal">Precio (€)</th>
                          <th className="p-2 border border-slate-200 dark:border-slate-800 pr-4 font-normal">Estado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {accountingAppointments.map((app) => (
                          <tr key={app.id} className="bg-[#DDEBF7] text-slate-900 text-xs font-normal">
                            <td className="p-2 pl-4 border border-slate-200 dark:border-slate-800 font-normal whitespace-nowrap">
                              {app.date.split("-").reverse().join("/")}
                            </td>
                            <td className="p-2 border border-slate-200 dark:border-slate-800 font-normal whitespace-nowrap">
                              {convertTo12Hour(app.time)}
                            </td>
                            <td className="p-2 border border-slate-200 dark:border-slate-800 font-normal whitespace-nowrap">
                              {app.clientName ? app.clientName.toUpperCase() : ""}
                            </td>
                            <td className="p-2 border border-slate-200 dark:border-slate-800 uppercase font-normal whitespace-nowrap">
                              {(app.customServiceName || (SERVICES.find(s => s.id === app.serviceId)?.name || app.serviceId)).toUpperCase()}
                            </td>
                            <td className="p-2 border border-slate-200 dark:border-slate-800 font-normal font-mono text-slate-900 whitespace-nowrap text-right">
                              {app.price}
                            </td>
                            <td className="p-2 pr-4 border border-slate-200 dark:border-slate-800 font-normal whitespace-nowrap text-left text-slate-800">
                              {app.status === "cobrada" ? "Cobrado" : "Pendiente"}
                            </td>
                          </tr>
                        ))}

                        {/* Spacer Empty Row */}
                        <tr className="bg-[#DDEBF7] h-5">
                          <td colSpan={6} className="p-1 border border-slate-200 dark:border-slate-800">&nbsp;</td>
                        </tr>

                        {/* Totals Rows aligned exactly with the export schema (Columns empty on left, labels and formulas on right) */}
                        <tr className="bg-[#DDEBF7] text-slate-900">
                          <td colSpan={3} className="p-2 border border-slate-200 dark:border-slate-800"></td>
                          <td className="p-2 border border-slate-200 dark:border-slate-800 font-normal">TOTAL COBRADO</td>
                          <td className="p-2 border border-slate-200 dark:border-slate-800 font-mono text-right font-normal">
                            {rangeEarningsCobrado}
                          </td>
                          <td className="p-2 pr-4 border border-slate-200 dark:border-slate-800 font-normal text-slate-700">Cobrado</td>
                        </tr>

                        <tr className="bg-[#DDEBF7] text-slate-900">
                          <td colSpan={3} className="p-2 border border-slate-200 dark:border-slate-800"></td>
                          <td className="p-2 border border-slate-200 dark:border-slate-800 font-normal">TOTAL PENDIENTE</td>
                          <td className="p-2 border border-slate-200 dark:border-slate-800 font-mono text-right font-normal">
                            {rangeEarningsPendiente}
                          </td>
                          <td className="p-2 pr-4 border border-slate-200 dark:border-slate-800 font-normal text-slate-700">Pendiente</td>
                        </tr>

                        <tr className="bg-[#DDEBF7] text-slate-900">
                          <td colSpan={3} className="p-2 border border-slate-200 dark:border-slate-800"></td>
                          <td className="p-2 border border-slate-200 dark:border-slate-800 font-normal">TOTAL ACUMULADO</td>
                          <td className="p-2 border border-slate-200 dark:border-slate-800 font-mono text-right font-normal">
                            {rangeEarningsTotal}
                          </td>
                          <td className="p-2 pr-4 border border-slate-200 dark:border-slate-800 font-normal text-slate-700">Maximo</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>



          {/* New Appointment Drawer */}
          <AppointmentForm
            isOpen={isFormOpen}
            onClose={() => setIsFormOpen(false)}
            selectedDate={selectedDate}
            selectedTime={selectedTimeForNewApp}
            onAddAppointment={handleAddAppointment}
            editingAppointment={editingAppointment}
            onUpdateAppointment={handleUpdateAppointment}
            onDeleteAppointment={handleDeleteAppointment}
            availableHours={(() => {
              const fullHours = getTimelineHours(selectedDate).filter(h => !isSlotInPast(h, selectedDate));
              const bookedHours = appointmentsOnSelectedDay.map(app => convertTo12Hour(app.time));
              return fullHours.filter(h => !bookedHours.includes(convertTo12Hour(h)));
            })()}
          />

          {clientToDelete && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
              <div className="bg-white dark:bg-slate-950 rounded-3xl p-6 max-w-sm w-full border-t border-l border-r border-b-[5px] border-slate-100 dark:border-slate-900 border-b-slate-350 dark:border-b-slate-800 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150">
                <div className="flex gap-3 items-start">
                  <div className="w-12 h-12 rounded-full bg-red-50 dark:bg-red-950/45 flex items-center justify-center text-red-500 shrink-0">
                    <Trash2 size={24} className="stroke-[2.5]" />
                  </div>
                  <div>
                    <h3 className="text-lg font-extrabold text-slate-900 dark:text-white leading-tight">
                      ¿Borrar cliente?
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold mt-1">
                      {clientToDelete.name}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-350 leading-relaxed font-semibold">
                  ¿Estás seguro de que quieres borrar a este cliente? Se eliminará de la lista y se cancelarán permanentemente todas sus citas asociadas en la agenda de forma definitiva. Esta acción no se puede deshacer.
                </p>

                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setClientToDelete(null)}
                    className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold font-sans cursor-pointer transition-all border-b-[3px] border-b-slate-300 dark:border-b-red-800 border-t border-l border-r border-transparent active:translate-y-[1px] active:border-b"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleDeleteClient(clientToDelete.name, clientToDelete.phone);
                      setClientToDelete(null);
                    }}
                    className="flex-1 py-2.5 bg-gradient-to-b from-red-500 to-red-600 text-white rounded-xl text-xs font-bold font-sans cursor-pointer hover:from-red-550 hover:to-red-650 transition-all border-b-[3px] border-b-red-800 border-t border-l border-r border-red-400 active:translate-y-[1px] active:border-b"
                  >
                    Sí, eliminar
                  </button>
                </div>
              </div>
            </div>
          )}

          {appointmentToDelete && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
              <div className="bg-white dark:bg-slate-950 rounded-3xl p-6 max-w-sm w-full border-t border-l border-r border-b-[5px] border-slate-100 dark:border-slate-900 border-b-slate-350 dark:border-b-slate-800 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150">
                <div className="flex gap-3 items-start">
                  <div className="w-12 h-12 rounded-full bg-red-50 dark:bg-red-950/45 flex items-center justify-center text-red-500 shrink-0">
                    <Trash2 size={24} className="stroke-[2.5]" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight">
                      ¿Qué deseas borrar?
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold mt-1">
                      Cliente: {appointmentToDelete.clientName}
                    </p>
                  </div>
                </div>

                <p className="text-[11px] text-slate-600 dark:text-slate-350 leading-relaxed font-semibold">
                  Selecciona si deseas cancelar únicamente esta cita de la agenda o eliminar la ficha completa de este cliente, lo que borrará su historial por completo de forma definitiva.
                </p>

                <div className="flex flex-col gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleDeleteAppointment(appointmentToDelete.id);
                      setAppointmentToDelete(null);
                    }}
                    className="w-full py-2.5 bg-gradient-to-b from-red-500 to-red-600 text-white rounded-xl text-xs font-bold font-sans cursor-pointer hover:from-red-550 hover:to-red-650 transition-all border-b-[3px] border-b-red-800 border-t border-l border-r border-red-400 active:translate-y-[1px] active:border-b"
                  >
                    Cancelar SOLO esta cita
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleDeleteClient(appointmentToDelete.clientName, appointmentToDelete.phone);
                      setAppointmentToDelete(null);
                    }}
                    className="w-full py-2.5 bg-rose-50 dark:bg-red-955/20 hover:bg-rose-100 dark:hover:bg-red-950/40 text-rose-800 dark:text-rose-455 rounded-xl text-xs font-bold font-sans cursor-pointer transition-all border-b-[3px] border-b-rose-200 dark:border-b-red-900 border-t border-l border-r border-transparent active:translate-y-[1px] active:border-b"
                  >
                    Borrar CLIENTE y todo su historial
                  </button>
                  <button
                    type="button"
                    onClick={() => setAppointmentToDelete(null)}
                    className="w-full py-2 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 text-slate-750 dark:text-slate-300 rounded-xl text-xs font-bold font-sans cursor-pointer transition-all border-b-[3px] border-b-slate-300 dark:border-b-slate-800 border-t border-l border-r border-transparent active:translate-y-[1px] active:border-b"
                  >
                    Volver atrás
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
