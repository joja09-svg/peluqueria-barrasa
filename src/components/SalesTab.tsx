/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from "react";
import { Sale, Appointment } from "../types";
import { 
  ShoppingBag, 
  Plus, 
  Trash2, 
  Download, 
  Search, 
  Tag, 
  Calendar, 
  User, 
  DollarSign, 
  TrendingUp,
  BarChart3,
  CalendarDays,
  Sparkles,
  Inbox,
  Apple,
  Flower,
  Leaf,
  Bug,
  Droplet
} from "lucide-react";

interface SalesTabProps {
  sales: Sale[];
  appointments: Appointment[];
  onAddSale: (sale: Omit<Sale, "id">) => Promise<void>;
  onDeleteSale: (id: string) => Promise<void>;
  selectedDate: string;
}

const PRODUCT_AUTOFILLS = ["ACEITE", "MIEL", "NUECES", "MANZANAS"];
const PRODUCT_PRICES: Record<string, string> = {
  "ACEITE": "12.50",
  "MIEL": "6.00",
  "NUECES": "5.00",
  "MANZANAS": "3.50"
};

export default function SalesTab({
  sales,
  appointments,
  onAddSale,
  onDeleteSale,
  selectedDate,
}: SalesTabProps) {
  // Form States
  const [clientName, setClientName] = useState("");
  const [saleToDelete, setSaleToDelete] = useState<Sale | null>(null);
  const [productName, setProductName] = useState("");
  const [quantity, setQuantity] = useState<number>(1);
  const [price, setPrice] = useState<string>("");
  const [saleDate, setSaleDate] = useState(() => {
    if (selectedDate) return selectedDate;
    const d = new Date();
    const year = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${m}-${day}`;
  });

  // Ref for product name input to support native character selection autocomplete
  const productInputRef = React.useRef<HTMLInputElement>(null);

  // Filter States
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStartDate, setFilterStartDate] = useState("2026-06-01");
  const [filterEndDate, setFilterEndDate] = useState("2026-06-30");

  // Autocomplete Suggestions State
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Derive unique client names from current appointments for dynamic suggestion autocomplete
  const clientSuggestions = useMemo(() => {
    if (!clientName.trim()) return [];
    const query = clientName.toLowerCase();
    const uniqueNames = Array.from(
      new Set(
        appointments
          .map((app) => app.clientName.trim())
          .filter((name) => name.toLowerCase().includes(query))
      )
    );
    return uniqueNames.slice(0, 5); // Limit to top 5 suggestions
  }, [clientName, appointments]);

  // Handle price change to preserve exact float strings (e.g., "12.50")
  const handlePriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (val === "" || /^\d*[.,]?\d*$/.test(val)) {
      setPrice(val.replace(",", "."));
    }
  };

  // Auto-calculated Total
  const calculatedTotal = useMemo(() => {
    const unitPrice = parseFloat(price) || 0;
    return parseFloat((quantity * unitPrice).toFixed(2));
  }, [quantity, price]);

  // Form submission handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!clientName.trim()) {
      alert("Por favor, introduce el nombre del cliente.");
      return;
    }
    if (!productName.trim()) {
      alert("Por favor, introduce el nombre del producto o tratamiento.");
      return;
    }
    const unitPrice = parseFloat(price);
    if (isNaN(unitPrice) || unitPrice < 0) {
      alert("Por favor, introduce un precio unitario válido.");
      return;
    }
    if (quantity <= 0) {
      alert("La cantidad debe ser mayor que cero.");
      return;
    }

    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");

    const newSale: Omit<Sale, "id"> = {
      clientName: clientName.trim().toUpperCase(),
      productName: productName.trim().toUpperCase(),
      quantity: quantity,
      price: unitPrice,
      total: calculatedTotal,
      date: saleDate,
      time: `${hh}:${mm}`,
    };

    try {
      await onAddSale(newSale);
      // Reset descriptive states, preserve date
      setClientName("");
      setProductName("");
      setQuantity(1);
      setPrice("");
      setSearchQuery(""); // Clear search to show the newly added sale
    } catch (err) {
      console.error("Error al guardar la venta:", err);
    }
  };

  // Filter & Sort Sales
  const filteredSales = useMemo(() => {
    return sales
      .filter((sale) => {
        const inDateRange = sale.date >= filterStartDate && sale.date <= filterEndDate;
        if (!inDateRange) return false;

        if (!searchQuery.trim()) return true;
        const query = searchQuery.toLowerCase();
        return (
          sale.clientName.toLowerCase().includes(query) ||
          sale.productName.toLowerCase().includes(query)
        );
      })
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date); // Newest date first
        return b.time.localeCompare(a.time); // Newest time first
      });
  }, [sales, filterStartDate, filterEndDate, searchQuery]);

  // Statistics calculations
  const stats = useMemo(() => {
    let totalSalesValue = 0;
    let totalUnits = 0;
    filteredSales.forEach((sale) => {
      totalSalesValue += sale.total;
      totalUnits += sale.quantity;
    });
    const avgTicket = filteredSales.length > 0 ? totalSalesValue / filteredSales.length : 0;

    return {
      totalSalesValue: parseFloat(totalSalesValue.toFixed(2)),
      totalUnits,
      avgTicket: parseFloat(avgTicket.toFixed(2)),
      count: filteredSales.length,
    };
  }, [filteredSales]);

  // Product-wise stats breakdown to differentiate products with sales and units
  const productStats = useMemo(() => {
    const map = new Map<string, { name: string; quantity: number; total: number }>();
    filteredSales.forEach((sale) => {
      const name = sale.productName.trim();
      const key = name.toLowerCase();
      const existing = map.get(key) || { name, quantity: 0, total: 0 };
      existing.quantity += sale.quantity;
      existing.total += sale.total;
      map.set(key, existing);
    });
    return Array.from(map.values())
      .map((item) => ({
        name: item.name,
        quantity: item.quantity,
        total: parseFloat(item.total.toFixed(2)),
      }))
      .sort((a, b) => b.total - a.total || b.quantity - a.quantity);
  }, [filteredSales]);

  // Export Single Product Sales containing only Fecha, Hora, Cliente, Producto/Tratamiento, Total
  const handleExportSingleProductCSV = (prodName: string) => {
    const productSales = filteredSales.filter(
      (sale) => sale.productName.trim().toLowerCase() === prodName.trim().toLowerCase()
    );

    if (productSales.length === 0) {
      alert(`No hay ventas para el producto "${prodName}" en el rango seleccionado.`);
      return;
    }

    const headers = ["", "FECHA", "HORA", "CLIENTE", "PRODUCTO/TRATAMIENTO", "TOTAL (€)"];
    
    const rows = productSales.map((sale) => [
      "", // Column A stays empty
      sale.date.split("-").reverse().join("/"),
      sale.time,
      sale.clientName ? sale.clientName.toUpperCase() : "",
      sale.productName ? sale.productName.toUpperCase() : "",
      sale.total.toFixed(2),
    ]);

    const totalSum = productSales.reduce((sum, s) => sum + s.total, 0);
    rows.push(["", "", "", "", "", ""]);
    rows.push(["", "", "", "", "TOTAL ACUMULADO", totalSum.toFixed(2)]);

    const emptyFirstRow = ["", "", "", "", "", ""];
    const csvContent = [emptyFirstRow, headers, ...rows]
      .map((row) => row.map((val) => `"${val.replace(/"/g, '""')}"`).join(","))
      .join("\r\n");

    const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvContent], { 
      type: "text/csv;charset=utf-8;" 
    });
    
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    
    // Normalize and sanitize filename
    const sanitizedProdName = prodName.toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "_");

    link.setAttribute(
      "download", 
      `ventas_${sanitizedProdName}_${filterStartDate.replace(/-/g, "")}_al_${filterEndDate.replace(/-/g, "")}.csv`
    );
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export Sales to UTF-8 CSV with Excel-Friendly BOM - splits files for each product as requested
  const handleExportCSV = () => {
    if (filteredSales.length === 0) {
      alert("No hay ventas en el rango seleccionado para exportar.");
      return;
    }

    const uniqueProducts: string[] = Array.from(
      new Set(filteredSales.map((sale) => sale.productName.trim()))
    ) as string[];

    uniqueProducts.forEach((prodName) => {
      handleExportSingleProductCSV(prodName);
    });
  };

  return (
    <div id="sales-tab-view" className="space-y-4 animate-in fade-in duration-300">
      
      {/* Dynamic Form Card for Writing/Manual Inputs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/50 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-4">
          <div className="flex items-center -space-x-2.5">
            {/* Droplet representing Aceituna/Aceite */}
            <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shadow-[0_2px_8px_-1px_rgba(16,185,129,0.25)] border-2 border-white dark:border-slate-900 transition-transform hover:-translate-y-0.5" title="Aceituna (Aceite)">
              <Droplet size={14} className="stroke-[2.5] fill-emerald-500/20" />
            </div>
            {/* Bee representing Abeja/Miel */}
            <div className="w-8 h-8 rounded-full bg-yellow-100 dark:bg-yellow-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shadow-[0_2px_8px_-1px_rgba(245,158,11,0.25)] border-2 border-white dark:border-slate-900 transition-transform hover:-translate-y-0.5" title="Abeja (Miel)">
              <Bug size={14} className="stroke-[2.5] fill-amber-500/10" />
            </div>
            {/* Leaf representing Nuez/Nueces */}
            <div className="w-8 h-8 rounded-full bg-orange-100 dark:bg-orange-950/40 text-orange-700 dark:text-orange-400 flex items-center justify-center shadow-[0_2px_8px_-1px_rgba(234,88,12,0.25)] border-2 border-white dark:border-slate-900 transition-transform hover:-translate-y-0.5" title="Nuez (Nueces)">
              <Leaf size={14} className="stroke-[2.5]" />
            </div>
            {/* Apple representing Manzana/Manzanas */}
            <div className="w-8 h-8 rounded-full bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-450 flex items-center justify-center shadow-[0_2px_8px_-1px_rgba(244,63,94,0.25)] border-2 border-white dark:border-slate-900 transition-transform hover:-translate-y-0.5" title="Manzana (Manzanas)">
              <Apple size={14} className="stroke-[2.5] fill-rose-500/10" />
            </div>
          </div>
          <div>
            <h3 className="text-xs tracking-widest font-black text-slate-900 dark:text-slate-100 uppercase font-sans">
              VENTAS
            </h3>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 font-sans">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Sales Date Input */}
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 flex items-center gap-1">
                <Calendar size={10} />
                Fecha de Venta
              </label>
              <input
                type="date"
                required
                value={saleDate}
                onChange={(e) => setSaleDate(e.target.value)}
                className="w-full mt-1 bg-purple-50/10 dark:bg-slate-800/60 border border-purple-250 dark:border-purple-900/60 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500"
              />
            </div>

            {/* Client Name Input (with auto-suggest fallback) */}
            <div className="relative">
              <label className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 flex items-center gap-1">
                <User size={10} />
                Nombre del Cliente
              </label>
              <input
                type="text"
                required
                placeholder="EJ. JUANA PÉREZ"
                value={clientName}
                onChange={(e) => {
                  setClientName(e.target.value.toUpperCase());
                  setShowSuggestions(true);
                }}
                onBlur={() => {
                  // Small timeout ensures clicks on suggestions register before it hides
                  setTimeout(() => setShowSuggestions(false), 200);
                }}
                className="w-full mt-1 bg-purple-50/10 dark:bg-slate-800/60 border border-purple-250 dark:border-purple-900/60 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 uppercase"
                autoComplete="off"
              />
              {/* Autocomplete popup */}
              {showSuggestions && clientSuggestions.length > 0 && (
                <div className="absolute z-20 left-0 right-0 mt-1 bg-white dark:bg-slate-800 border border-purple-250 dark:border-purple-900/60 rounded-xl shadow-lg max-h-40 overflow-y-auto overflow-hidden divide-y divide-purple-100 dark:divide-purple-900/40">
                  {clientSuggestions.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onMouseDown={() => {
                        setClientName(name.toUpperCase());
                        setShowSuggestions(false);
                      }}
                      className="w-full text-left px-3 py-2 text-xs hover:bg-purple-50/60 dark:hover:bg-slate-750/60 text-slate-700 dark:text-slate-200 font-medium transition-colors"
                    >
                      {name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Product Name Input */}
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 flex items-center gap-1">
                <Tag size={10} />
                Producto / Tratamiento
              </label>
              <input
                ref={productInputRef}
                type="text"
                required
                placeholder="ACEITE-MIEL-NUECES-MANZANAS"
                value={productName}
                onChange={(e) => {
                  const value = e.target.value.toUpperCase();
                  const previousValue = productName;
                  setProductName(value);

                  // Auto-complete only if writing growing
                  if (value.length > previousValue.length) {
                    const match = PRODUCT_AUTOFILLS.find((p) => p.startsWith(value));
                    if (match) {
                      setProductName(match);
                      // Set default price if it is currently zero or blank
                      if (!price || price === "0.00" || price === "") {
                        setPrice(PRODUCT_PRICES[match]);
                      }
                      // Selection range
                      setTimeout(() => {
                        if (productInputRef.current) {
                          productInputRef.current.setSelectionRange(value.length, match.length);
                        }
                      }, 10);
                    }
                  }
                }}
                className="w-full mt-1 bg-purple-50/10 dark:bg-slate-800/60 border border-purple-250 dark:border-purple-900/60 rounded-xl px-3 py-2 text-xs font-semibold placeholder-slate-400 dark:placeholder-slate-500 placeholder:italic placeholder:font-normal focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 uppercase font-mono tracking-wide"
              />
              {/* Autofill product shortcut tags */}
              <div className="flex gap-1 mt-1.5 flex-wrap">
                {PRODUCT_AUTOFILLS.map((prod) => {
                  const isSelected = productName === prod;
                  return (
                    <button
                      key={prod}
                      type="button"
                      onClick={() => {
                        setProductName(prod);
                        setPrice(PRODUCT_PRICES[prod]);
                      }}
                      className={`text-[9.5px] px-2 py-0.5 rounded-lg font-bold border transition-all cursor-pointer select-none active:scale-95 ${
                        isSelected 
                          ? "bg-purple-600 text-white border-purple-750 shadow-3xs"
                          : "bg-purple-50/40 hover:bg-purple-100/60 dark:bg-purple-950/10 dark:hover:bg-purple-900/20 text-purple-750 dark:text-purple-300 border-purple-200/50 dark:border-purple-900/30"
                      }`}
                    >
                      {prod}
                    </button>
                  );
                })}
              </div>
            </div>
            {/* Qty and Price Input Grid container */}
            <div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 flex items-center gap-1 h-4">
                    <ShoppingBag size={10} className="text-slate-400/85" />
                    Cantidad
                  </label>
                  <select
                    value={quantity}
                    onChange={(e) => setQuantity(parseInt(e.target.value) || 1)}
                    className="w-full mt-1 bg-purple-50/10 dark:bg-slate-800/60 border border-purple-250 dark:border-purple-900/60 rounded-xl px-3 h-9 text-xs font-semibold text-center focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 cursor-pointer"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                      <option key={num} value={num} className="bg-white dark:bg-slate-800 text-slate-850 dark:text-slate-100">
                        {num}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 flex items-center gap-1 h-4">
                    <DollarSign size={10} className="text-slate-400/85" />
                    Precio Unitario (€)
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="0.00"
                    value={price}
                    onChange={handlePriceChange}
                    className="w-full mt-1 bg-purple-50/10 dark:bg-slate-800/60 border border-purple-250 dark:border-purple-900/60 rounded-xl px-3 h-9 text-xs font-semibold text-center focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Pricing Preview Panel */}
          <div className="bg-rose-50/40 dark:bg-slate-800/40 border border-rose-100/50 dark:border-slate-800 rounded-2xl p-3 flex items-center justify-between mt-1">
            <span className="text-[10px] uppercase font-extrabold tracking-wider text-rose-900/75 dark:text-rose-400">
              Total Calculado
            </span>
            <div className="flex items-baseline gap-1">
              <span className="text-lg font-black text-rose-950 dark:text-rose-300 font-mono">
                {calculatedTotal}
              </span>
              <span className="text-[10px] font-bold text-rose-900/75 dark:text-rose-400">€</span>
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-2 bg-gradient-to-b from-rose-800 to-rose-900 hover:from-rose-850 hover:to-rose-950 text-white text-xs font-extrabold rounded-2xl transition-all flex items-center justify-center gap-2 cursor-pointer mt-2 border-t border-l border-r border-b-[4px] border-rose-800 dark:border-rose-955 border-b-rose-950 dark:border-b-rose-900 active:border-b active:translate-y-[2px]"
          >
            <Plus size={14} className="stroke-[3]" />
            Guardar Venta
          </button>
        </form>
      </div>

      {/* Date Range Filter & Sales Accounting Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/50 dark:border-slate-800 rounded-3xl p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs uppercase font-extrabold tracking-widest text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <CalendarDays size={14} />
            Filtro de Contabilidad
          </h3>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500">Desde</label>
            <input
              type="date"
              value={filterStartDate}
              onChange={(e) => setFilterStartDate(e.target.value)}
              className="w-full mt-1 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/50 dark:border-slate-700/60 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-amber-500"
            />
          </div>
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500">Hasta</label>
            <input
              type="date"
              value={filterEndDate}
              onChange={(e) => setFilterEndDate(e.target.value)}
              className="w-full mt-1 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/50 dark:border-slate-700/60 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-amber-500"
            />
          </div>
        </div>
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/50 dark:border-slate-800 p-4 rounded-2xl text-center shadow-xs">
          <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block flex items-center justify-center gap-1.5">
            <TrendingUp size={11} className="text-emerald-500" />
            Ventas €
          </span>
          <span className="text-base font-black text-emerald-600 dark:text-emerald-400 block mt-1 font-mono">
            {stats.totalSalesValue}€
          </span>
          <span className="text-[8px] text-zinc-400 font-semibold">{stats.count} Transacciones</span>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200/50 dark:border-slate-800 p-4 rounded-2xl text-center shadow-xs">
          <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block flex items-center justify-center gap-1.5">
            <ShoppingBag size={11} className="text-rose-500" />
            Unidades
          </span>
          <span className="text-base font-black text-rose-600 dark:text-rose-400 block mt-1 font-mono">
            {stats.totalUnits}
          </span>
          <span className="text-[8px] text-zinc-400 font-semibold">Productos vendidos</span>
        </div>
      </div>

      {/* Product-wise Breakdown Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/50 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-rose-100 dark:bg-rose-950/40 text-rose-900 dark:text-rose-400 flex items-center justify-center">
            <BarChart3 size={14} className="stroke-[2.5]" />
          </div>
          <div>
            <h3 className="text-xs uppercase font-extrabold tracking-widest text-slate-800 dark:text-slate-200">
              Desglose por Producto
            </h3>
            <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">
              Ventas acumuladas y unidades vendidas por variedad de producto.
            </p>
          </div>
        </div>

        {productStats.length === 0 ? (
          <p className="text-[10px] text-slate-400 dark:text-slate-500 italic text-center py-2">
            No hay productos vendidos en este rango.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-150/40 dark:border-slate-800 text-[9px] uppercase font-bold text-slate-400 dark:text-slate-500">
                  <th className="py-2 pr-2">Producto / Tratamiento</th>
                  <th className="py-2 px-2 text-right w-20">Unidades</th>
                  <th className="py-2 px-2 text-right w-24">Ventas Totales</th>
                  <th className="py-2 pl-2 text-center w-12">Exportar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-150/40 dark:divide-slate-800/60 font-medium">
                {productStats.map((item) => (
                  <tr key={item.name} className="hover:bg-slate-50/40 dark:hover:bg-slate-950/5">
                    <td className="py-2.5 pr-2 font-bold text-slate-700 dark:text-slate-300 truncate max-w-[170px]" title={item.name}>
                      {item.name}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-[11px] text-slate-600 dark:text-slate-400">
                      {item.quantity} {item.quantity === 1 ? 'ud' : 'uds'}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-[11px] text-emerald-600 dark:text-emerald-400 font-bold whitespace-nowrap">
                      {item.total.toFixed(2)}€
                    </td>
                    <td className="py-2.5 pl-2 text-center whitespace-nowrap">
                      <button
                        onClick={() => handleExportSingleProductCSV(item.name)}
                        className="w-7 h-7 bg-gradient-to-b from-white to-slate-100 dark:from-slate-800 dark:to-slate-850 text-amber-600 rounded-lg flex items-center justify-center mx-auto transition-all cursor-pointer border-t border-l border-r border-b-[2.5px] border-slate-200 dark:border-slate-700 border-b-slate-300 dark:border-b-slate-900 active:border-b active:translate-y-[1.5px] shadow-3xs"
                        title={`Exportar CSV de ${item.name}`}
                      >
                        <Download size={11} className="stroke-[2.5]" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Main Sales List Grid Table with CSV Export */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/50 dark:border-slate-800 rounded-3xl shadow-xs overflow-hidden">
        
        {/* Header toolbar */}
        <div className="bg-slate-100/60 dark:bg-slate-800/50 px-4 py-3 border-b border-slate-200/50 dark:border-slate-800/80 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-[10px] uppercase font-black text-slate-500 dark:text-slate-400">
               Contabilidad de Ventas
            </h3>
            <p className="text-[8px] text-slate-400 dark:text-slate-500 font-medium tracking-wider uppercase mt-0.5">
              Historial de productos del {filterStartDate.split("-").reverse().join("/")} al {filterEndDate.split("-").reverse().join("/")}
            </p>
          </div>
          
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportCSV}
              disabled={filteredSales.length === 0}
              className="h-8 pl-2 w-full pr-3 sm:w-auto bg-gradient-to-b from-amber-450 to-amber-500 hover:from-amber-500 hover:to-amber-600 text-white rounded-xl flex items-center justify-center gap-1.5 shadow-sm text-[10px] font-black tracking-wider uppercase disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-all border-t border-l border-r border-b-[3px] border-amber-350 border-b-amber-700 active:border-b active:translate-y-[2px]"
              title="Descargar historial de ventas en formato CSV"
            >
              <Download size={12} className="stroke-[2.5]" />
              <span>Exportar CSV</span>
            </button>
          </div>
        </div>

        {/* Live Search bar for sales */}
        <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800/60 flex items-center gap-2 bg-slate-50/50 dark:bg-slate-950/10">
          <Search size={12} className="text-slate-400 shrink-0" />
          <input
            type="text"
            placeholder="Buscar por cliente o producto..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-transparent border-none text-[11px] font-medium text-slate-700 dark:text-slate-200 placeholder-slate-400 focus:outline-none"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="text-[9px] bg-gradient-to-b from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-850 text-slate-650 dark:text-slate-400 px-2 py-0.5 rounded-lg border-t border-l border-r border-b-[2px] border-slate-200 dark:border-slate-700 border-b-slate-350 dark:border-b-slate-900 active:border-b active:translate-y-[1px] font-bold cursor-pointer"
            >
              Limpiar
            </button>
          )}
        </div>

        {filteredSales.length === 0 ? (
          <div className="p-10 text-center text-slate-400 dark:text-slate-500 bg-slate-50/30 dark:bg-slate-950/5">
            <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400/80 dark:text-slate-600 flex items-center justify-center mx-auto mb-2 select-none">
              <Inbox size={20} />
            </div>
            <p className="text-xs font-semibold">No se encontraron ventas</p>
            <p className="text-[10px] text-slate-400 mt-0.5">Escribe una venta arriba o cambia tu rango de fechas.</p>
          </div>
        ) : (
          /* table wrapping overflow container - styled with a min width to avoid wrapping layout cutoffs on small mobile screens */
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse min-w-[450px]">
              <thead>
                <tr className="bg-slate-50/60 dark:bg-slate-950/25 text-slate-400 dark:text-slate-500 text-[9px] uppercase font-black tracking-wider border-b border-slate-200/20 dark:border-slate-800">
                  <th className="p-2.5 pl-4 w-20">Fecha</th>
                  <th className="p-2.5 w-24">Cliente</th>
                  <th className="p-2.5">Producto/Tratamiento</th>
                  <th className="p-2.5 w-24 text-right">Total</th>
                  <th className="p-2.5 pr-4 w-10 text-center">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-150/40 dark:divide-slate-800/60">
                {filteredSales.map((sale) => (
                  <tr 
                    key={sale.id} 
                    className="hover:bg-slate-50/50 dark:hover:bg-slate-950/10 font-medium transition-colors"
                  >
                    <td className="p-2.5 pl-4 font-mono text-[10px] text-slate-400 whitespace-nowrap">
                      <div className="font-semibold text-slate-500 dark:text-slate-400">
                        {sale.date.split("-").reverse().join("/")}
                      </div>
                      <div className="text-[8px] text-slate-400 font-normal">{sale.time}</div>
                    </td>
                    <td className="p-2.5 font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap truncate max-w-[100px]">
                      {sale.clientName}
                    </td>
                    <td className="p-2.5 text-slate-700 dark:text-slate-350 font-semibold truncate max-w-[150px]">
                      {sale.productName}
                    </td>
                    <td className="p-2.5 text-right font-mono font-bold text-rose-950 dark:text-rose-450 whitespace-nowrap">
                      {sale.total.toFixed(2)}€
                    </td>
                    <td className="p-2.5 pr-4 text-center whitespace-nowrap">
                      <button
                        onClick={() => setSaleToDelete(sale)}
                        className="w-7 h-7 bg-gradient-to-b from-red-50 to-red-100/60 dark:from-red-950/30 dark:to-red-900/10 text-rose-800 hover:text-rose-900 rounded-lg flex items-center justify-center transition-all cursor-pointer border-t border-l border-r border-b-[2.5px] border-rose-100 dark:border-rose-955 border-b-rose-250 dark:border-b-rose-900 active:border-b active:translate-y-[1.5px] shadow-3xs"
                        title="Eliminar venta"
                      >
                        <Trash2 size={12} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50/80 dark:bg-slate-950/40 border-t-2 border-slate-200 dark:border-slate-800 font-bold">
                <tr className="bg-slate-100/50 dark:bg-slate-900/50 text-slate-950 dark:text-white border-t border-slate-200 dark:border-slate-800">
                  <td className="p-3 pl-4 font-black text-xs uppercase" colSpan={3}>
                    TOTAL VENTAS
                  </td>
                  <td className="p-3 text-right font-mono font-black text-xs text-rose-950 dark:text-rose-450 whitespace-nowrap">
                    {stats.totalSalesValue.toFixed(2)}€
                  </td>
                  <td className="p-3 pr-4 text-center font-black text-[10px] text-slate-400 uppercase tracking-wider">
                    {stats.totalUnits} UDS
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {saleToDelete && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-950 rounded-3xl p-6 max-w-sm w-full border-t border-l border-r border-b-[5px] border-slate-100 dark:border-slate-900 border-b-slate-350 dark:border-b-slate-800 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex gap-3 items-start">
              <div className="w-12 h-12 rounded-full bg-red-50 dark:bg-red-950/45 flex items-center justify-center text-red-500 shrink-0">
                <Trash2 size={24} className="stroke-[2.5]" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white leading-tight">
                  ¿Eliminar venta?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold mt-1">
                  {saleToDelete.productName} ({saleToDelete.total.toFixed(2)}€) para {saleToDelete.clientName}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-350 leading-relaxed font-semibold">
              ¿Estás seguro de que quieres eliminar este registro de venta? Esta acción no se puede deshacer.
            </p>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setSaleToDelete(null)}
                className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold font-sans cursor-pointer transition-all border-b-[3px] border-b-slate-300 dark:border-b-red-800 border-t border-l border-r border-transparent active:translate-y-[1px] active:border-b"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteSale(saleToDelete.id);
                  setSaleToDelete(null);
                }}
                className="flex-1 py-2.5 bg-gradient-to-b from-red-500 to-red-600 text-white rounded-xl text-xs font-bold font-sans cursor-pointer hover:from-red-550 hover:to-red-650 transition-all border-b-[3px] border-b-red-800 border-t border-l border-r border-red-400 active:translate-y-[1px] active:border-b"
              >
                Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
