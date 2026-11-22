"use client";
import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { AgendaEvent, EventType } from '@/lib/mock-data';
import {
  ChevronLeft,
  ChevronRight,
  Calendar,
  MapPin,
  Truck,
  Building2,
  Store,
  Printer,
  Menu,
  Search,
  X,
  Plus,
  ArrowRight,
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle
} from 'lucide-react';
import { useAgenda } from '@/context/AgendaContext';
import Loader from '@/components/ui/Loader';

interface EventCalendarProps {
  events: AgendaEvent[];
  onToggleSidebar?: () => void;
}

const EVENT_TYPE_ORDER: EventType[] = ['Agencia Móvil', 'Unidad Móvil', 'Red de Agencias'];

const SUMMARY_THRESHOLD = 4;

export default function EventCalendar({ events, onToggleSidebar }: EventCalendarProps) {
  const { isLoading, handleSeed, isSeeding, openModal } = useAgenda();
  const [currentDate, setCurrentDate] = useState(new Date());

  // Confirmation modal when clicking an empty day
  const [confirmDateModal, setConfirmDateModal] = useState<{ isOpen: boolean; date: string | null }>({
    isOpen: false,
    date: null
  });

  // Slide-over Day Drawer state
  const [drawerState, setDrawerState] = useState<{
    isOpen: boolean;
    day: number;
    dateStr: string;
    initialTypeFilter: EventType | 'Todos';
  }>({
    isOpen: false,
    day: 0,
    dateStr: '',
    initialTypeFilter: 'Todos'
  });

  const [drawerSearch, setDrawerSearch] = useState('');
  const [drawerTypeFilter, setDrawerTypeFilter] = useState<EventType | 'Todos'>('Todos');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Close drawer on Escape key
  useEffect(() => {
    if (!drawerState.isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerState(prev => ({ ...prev, isOpen: false }));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [drawerState.isOpen]);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const monthNames = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
  ];
  const dayNames = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  const fullDayNames = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells = firstDay + daysInMonth;
  const totalWeeks = Math.ceil(totalCells / 7);
  const trailingBlanksCount = totalWeeks * 7 - totalCells;

  const eventsInMonth = useMemo(() => {
    const startStr = `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const endStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;
    return events.filter(event => {
      if (event.segments && event.segments.length > 0) {
        return event.segments.some(seg => seg.startDate <= endStr && seg.endDate >= startStr);
      }
      return event.startDate <= endStr && event.endDate >= startStr;
    });
  }, [events, year, month, daysInMonth]);

  const getEventStyle = (type: EventType) => {
    switch (type) {
      case 'Agencia Móvil':
        return {
          bg: 'bg-[#00205B]',
          softBg: 'bg-[#00205B]/10',
          softText: 'text-[#00205B]',
          border: 'border-[#00205B]/20',
          text: 'text-white',
          icon: <Building2 className="w-3 h-3 shrink-0" />,
          solid: '#00205B',
          shortLabel: 'Agencia Móvil'
        };
      case 'Unidad Móvil':
        return {
          bg: 'bg-[#FE5000]',
          softBg: 'bg-[#FE5000]/10',
          softText: 'text-[#FE5000]',
          border: 'border-[#FE5000]/20',
          text: 'text-white',
          icon: <Truck className="w-3 h-3 shrink-0" />,
          solid: '#FE5000',
          shortLabel: 'Unidad Móvil'
        };
      case 'Red de Agencias':
        return {
          bg: 'bg-[#009639]',
          softBg: 'bg-[#009639]/10',
          softText: 'text-[#009639]',
          border: 'border-[#009639]/20',
          text: 'text-white',
          icon: <Store className="w-3 h-3 shrink-0" />,
          solid: '#009639',
          shortLabel: 'Red Agencias'
        };
      default:
        return {
          bg: 'bg-gray-500',
          softBg: 'bg-gray-100',
          softText: 'text-gray-700',
          border: 'border-gray-200',
          text: 'text-white',
          icon: <Calendar className="w-3 h-3 shrink-0" />,
          solid: '#6b7280',
          shortLabel: 'Otro'
        };
    }
  };

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case 'Culminado':
        return {
          cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
          icon: <CheckCircle2 className="w-3 h-3" />
        };
      case 'En Proceso':
        return {
          cls: 'bg-amber-50 text-amber-700 border-amber-200',
          icon: <Clock className="w-3 h-3" />
        };
      case 'Cancelado':
        return {
          cls: 'bg-red-50 text-red-700 border-red-200',
          icon: <XCircle className="w-3 h-3" />
        };
      default:
        return {
          cls: 'bg-blue-50 text-blue-700 border-blue-200',
          icon: <AlertCircle className="w-3 h-3" />
        };
    }
  };

  const blanks = Array.from({ length: firstDay }, (_, i) => i);
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const trailingBlanks = Array.from({ length: trailingBlanksCount }, (_, i) => i);

  const getDateStr = (day: number) =>
    `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  const getEventsForDay = (day: number) => {
    const dateStr = getDateStr(day);
    return events.filter(event => {
      if (event.segments && event.segments.length > 0) {
        return event.segments.some(seg => seg.startDate <= dateStr && seg.endDate >= dateStr);
      }
      return event.startDate <= dateStr && event.endDate >= dateStr;
    });
  };

  const handlePrevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const handleNextMonth = () => setCurrentDate(new Date(year, month + 1, 1));
  const handleSetMonth = (m: number) => setCurrentDate(new Date(year, m, 1));

  const openDayDrawer = (day: number, filterType: EventType | 'Todos' = 'Todos') => {
    setDrawerSearch('');
    setDrawerTypeFilter(filterType);
    setDrawerState({
      isOpen: true,
      day,
      dateStr: getDateStr(day),
      initialTypeFilter: filterType
    });
  };

  const handleDayClick = (day: number, dayEventsCount: number) => {
    if (dayEventsCount > 0) {
      openDayDrawer(day, 'Todos');
    } else {
      setConfirmDateModal({ isOpen: true, date: getDateStr(day) });
    }
  };

  const formatDateLabel = (dateStr: string | null) => {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    const date = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
    return `${date.getDate()} de ${monthNames[date.getMonth()]} de ${date.getFullYear()}`;
  };

  const formatFullDayLabel = (dateStr: string) => {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    const date = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
    return `${fullDayNames[date.getDay()]}, ${date.getDate()} de ${monthNames[date.getMonth()]}`;
  };

  // Live events for the currently opened drawer day
  const drawerDayEvents = useMemo(() => {
    if (!drawerState.isOpen || !drawerState.day) return [];
    return getEventsForDay(drawerState.day);
  }, [drawerState.isOpen, drawerState.day, events, year, month]);

  const drawerCountsByType = useMemo(() => {
    const counts: Record<EventType, number> = {
      'Agencia Móvil': 0,
      'Unidad Móvil': 0,
      'Red de Agencias': 0
    };
    drawerDayEvents.forEach(ev => {
      if (counts[ev.type] !== undefined) counts[ev.type]++;
    });
    return counts;
  }, [drawerDayEvents]);

  const filteredDrawerEvents = useMemo(() => {
    return drawerDayEvents.filter(ev => {
      if (drawerTypeFilter !== 'Todos' && ev.type !== drawerTypeFilter) return false;
      if (drawerSearch.trim()) {
        const q = drawerSearch.toLowerCase();
        const matchName = ev.eventName?.toLowerCase().includes(q);
        const matchLoc = ev.location?.toLowerCase().includes(q);
        const matchState = ev.state?.toLowerCase().includes(q);
        const matchAgency = ev.agencyCode?.toLowerCase().includes(q);
        if (!matchName && !matchLoc && !matchState && !matchAgency) return false;
      }
      return true;
    });
  }, [drawerDayEvents, drawerTypeFilter, drawerSearch]);

  if (isLoading) {
    return <Loader />;
  }

  const gridRowsClass =
    totalWeeks <= 4 ? 'grid-rows-4' : totalWeeks === 5 ? 'grid-rows-5' : 'grid-rows-6';

  return (
    <>
      <style dangerouslySetInnerHTML={{
        __html: `
        @media print {
          @page {
            size: landscape;
            margin: 5mm !important;
          }
          html, body, main, #__next, .pantalla-completa {
            padding: 0 !important;
            margin: 0 !important;
            height: 100vh !important;
            min-height: 100vh !important;
            background: white !important;
            overflow: hidden !important;
            display: block !important;
          }
          body * {
            visibility: hidden;
          }
          #print-calendar-container, #print-calendar-container * {
            visibility: visible;
          }
          #print-calendar-container {
            position: absolute;
            left: 0;
            top: 0;
            width: 100vw;
            height: 98vh !important;
            max-height: 98vh !important;
            margin: 0;
            padding: 0;
            box-shadow: none !important;
            border: none !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: flex-start !important;
            overflow: hidden !important;
          }
          #print-calendar-grid {
            flex-grow: 1 !important;
            height: 100% !important;
            display: grid !important;
          }
          #print-calendar-grid > div {
            min-height: 0 !important;
            height: 100% !important;
            overflow: hidden !important;
            page-break-inside: avoid;
            padding: 2px !important;
          }
          ::-webkit-scrollbar { display: none; }
        }
      `}} />

      <div className="w-full h-[calc(100vh-195px)] min-h-[540px] flex flex-col gap-2 print:h-screen">
        {events.length === 0 && (
          <div className="bg-orange-50 border-2 border-orange-200 rounded-2xl p-4 text-center shrink-0">
            <h3 className="text-lg font-bold text-[#FE5000] mb-1">Base de Datos Vacía</h3>
            <p className="text-sm text-gray-600 mb-3">
              No se encontraron operativos. Puedes comenzar a crearlos manualmente o sembrar la base de datos con los datos de prueba.
            </p>
            <button
              onClick={handleSeed}
              disabled={isSeeding}
              className="px-5 py-2 bg-[#FE5000] text-white rounded-xl text-sm font-bold shadow-md hover:bg-orange-600 disabled:opacity-50 transition-colors"
            >
              {isSeeding ? 'Sembrando Datos...' : 'Sembrar Datos de Prueba (Seed)'}
            </button>
          </div>
        )}

        <div id="print-calendar-container" className="w-full flex-1 min-h-0 flex flex-col relative z-10 print-wrapper">
          {/* Header Superior: Año, Resumen y Controles */}
          <div className="flex flex-wrap items-center justify-between px-1 pb-1.5 gap-2 shrink-0 print:p-0 print:m-0">
            <div className="flex items-center gap-3">
              {onToggleSidebar && (
                <button
                  onClick={onToggleSidebar}
                  className="p-2 -ml-2 rounded-full hover:bg-slate-100 transition-colors text-slate-600 print:hidden"
                  title="Abrir Panel de Control"
                >
                  <Menu className="w-5 h-5" />
                </button>
              )}
              <h2 className="text-2xl font-black text-[#00205B] tracking-tight leading-none">
                <span className="print:hidden">{year}</span>
                <span className="hidden print:inline">{monthNames[month]} {year}</span>
              </h2>
              <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 font-medium px-3 py-1 bg-white border border-slate-200 rounded-full shadow-sm print:hidden">
                <span className="font-bold text-[#00205B]">{eventsInMonth.length} Eventos</span>
              </div>
              {/* Leyenda compacta */}
              <div className="hidden xl:flex items-center gap-3 ml-2 text-[11px] font-semibold text-slate-500 print:hidden">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#00205B]" /> Agencia Móvil
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FE5000]" /> Unidad Móvil
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#009639]" /> Red de Agencias
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 print:hidden">
              <button
                onClick={() => window.print()}
                className="px-3.5 py-2 bg-[#FE5000] text-white rounded-xl text-xs font-bold hover:bg-[#E04700] transition-colors shadow-sm flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span className="hidden sm:inline">Imprimir</span>
              </button>
              <div className="flex bg-white rounded-xl shadow-sm border border-slate-200 p-0.5">
                <button
                  onClick={handlePrevMonth}
                  className="p-1.5 text-slate-500 rounded-lg hover:bg-slate-100 transition-colors"
                  title="Mes anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setCurrentDate(new Date())}
                  className="px-3 py-1 text-xs font-semibold text-slate-700 hover:text-[#00205B] transition-colors"
                >
                  Hoy
                </button>
                <button
                  onClick={handleNextMonth}
                  className="p-1.5 text-slate-500 rounded-lg hover:bg-slate-100 transition-colors"
                  title="Mes siguiente"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Barra de Meses Simétrica */}
          <div className="flex w-full bg-white rounded-t-2xl shadow-sm border border-slate-200 print:hidden mb-1.5 overflow-hidden divide-x divide-slate-100 shrink-0">
            {monthNames.map((mName, idx) => (
              <button
                key={mName}
                onClick={() => handleSetMonth(idx)}
                className={`flex-1 text-center py-1.5 px-1 text-[11px] lg:text-xs font-semibold tracking-wide uppercase transition-all border-b-[3px] ${
                  month === idx
                    ? 'border-[#FE5000] text-[#00205B] bg-slate-50 shadow-inner'
                    : 'border-transparent text-slate-500 hover:text-[#00205B] hover:bg-slate-50'
                }`}
              >
                <span className="block truncate w-full">{mName}</span>
              </button>
            ))}
          </div>

          {/* Cabecera de los Días */}
          <div className="grid grid-cols-7 shrink-0 mb-1 print:mb-0.5">
            {dayNames.map(day => (
              <div key={day} className="py-0.5 text-center text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                {day}
              </div>
            ))}
          </div>

          {/* Unified Canvas Grid — Altura fija sin scroll */}
          <div
            id="print-calendar-grid"
            className={`print-grid grid grid-cols-7 ${gridRowsClass} gap-[1px] bg-slate-200 border border-slate-200 rounded-b-2xl shadow-md flex-1 min-h-0 overflow-hidden print:border-none print:bg-transparent print:gap-0`}
          >
            {/* Leading Blanks */}
            {blanks.map(blank => (
              <div key={`blank-${blank}`} className="bg-slate-50/70 h-full min-h-0 print:hidden" />
            ))}

            {/* Days */}
            {days.map(day => {
              const dayEvents = getEventsForDay(day);
              const totalCount = dayEvents.length;
              const today = new Date();
              const isToday =
                day === today.getDate() && month === today.getMonth() && year === today.getFullYear();
              const isSummaryMode = totalCount >= SUMMARY_THRESHOLD;
              const isSelectedInDrawer = drawerState.isOpen && drawerState.day === day;

              // Group counts by EventType for summary chips & proportion bar
              const typeGroups = EVENT_TYPE_ORDER.map(type => ({
                type,
                count: dayEvents.filter(e => e.type === type).length
              })).filter(g => g.count > 0);

              return (
                <div
                  key={day}
                  onClick={() => handleDayClick(day, totalCount)}
                  className={`relative bg-white h-full min-h-0 px-2 py-1.5 print:p-1 flex flex-col group transition-all cursor-pointer overflow-hidden print:border print:border-slate-300 ${
                    isSelectedInDrawer
                      ? 'ring-2 ring-inset ring-[#FE5000] bg-orange-50/30'
                      : isSummaryMode
                      ? 'hover:bg-blue-50/30'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  {/* Barra micro-proporcional superior para días con múltiples eventos */}
                  {totalCount > 0 && (
                    <div className="absolute top-0 left-0 right-0 h-[3px] flex overflow-hidden">
                      {typeGroups.map(g => (
                        <div
                          key={g.type}
                          style={{
                            width: `${(g.count / totalCount) * 100}%`,
                            backgroundColor: getEventStyle(g.type).solid
                          }}
                        />
                      ))}
                    </div>
                  )}

                  {/* Cabecera del día */}
                  <div className="flex justify-between items-center mb-1 shrink-0 pt-0.5">
                    <span
                      className={`text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full transition-all ${
                        isToday
                          ? 'bg-[#FE5000] text-white shadow-sm'
                          : 'text-slate-700 group-hover:bg-slate-200/80'
                      }`}
                    >
                      {day}
                    </span>

                    <div className="flex items-center gap-1 print:hidden">
                      {totalCount > 0 && (
                        <span
                          className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-full leading-none ${
                            isSummaryMode
                              ? 'bg-[#00205B]/10 text-[#00205B]'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                          title={`${totalCount} operativo${totalCount === 1 ? '' : 's'} en este día`}
                        >
                          {totalCount}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          setConfirmDateModal({ isOpen: true, date: getDateStr(day) });
                        }}
                        className="w-5 h-5 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-[#FE5000] opacity-0 group-hover:opacity-100 transition-all"
                        title={`Agregar operativo el ${day} de ${monthNames[month]}`}
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Contenido del día: Modo Individual (1-3) vs Modo Resumen Inteligente (4+) */}
                  <div className="flex-1 min-h-0 flex flex-col justify-between gap-1 overflow-hidden">
                    {!isSummaryMode ? (
                      <div className="flex flex-col gap-1 overflow-hidden">
                        {dayEvents.map(event => {
                          const style = getEventStyle(event.type);
                          return (
                            <button
                              key={`${event.id}-${day}`}
                              onClick={e => {
                                e.stopPropagation();
                                openModal('menu', false, event.id);
                              }}
                              className={`w-full text-left px-2 py-0.5 rounded-md transition-all hover:brightness-110 cursor-pointer flex items-center gap-1.5 ${style.bg} shrink-0`}
                              title={`${event.type} - ${event.eventName}`}
                            >
                              <div className={`flex items-center gap-1 font-semibold text-[11px] leading-tight ${style.text} w-full min-w-0`}>
                                <span className="print:hidden">{style.icon}</span>
                                <span className="truncate">{event.eventName}</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <>
                        {/* Chips agrupados por tipo de operativo */}
                        <div className="flex flex-col gap-1 overflow-hidden">
                          {typeGroups.map(({ type, count }) => {
                            const style = getEventStyle(type);
                            return (
                              <button
                                key={`${day}-${type}`}
                                onClick={e => {
                                  e.stopPropagation();
                                  openDayDrawer(day, type);
                                }}
                                className={`w-full text-left px-2 py-0.5 rounded-md transition-all hover:brightness-110 cursor-pointer flex items-center justify-between gap-1 ${style.bg} ${style.text} shrink-0`}
                                title={`Ver ${count} de ${type}`}
                              >
                                <span className="flex items-center gap-1 text-[11px] font-semibold truncate min-w-0">
                                  <span className="print:hidden">{style.icon}</span>
                                  <span className="truncate">{style.shortLabel}</span>
                                </span>
                                <span className="text-[10px] font-black bg-white/20 px-1.5 py-0.2 rounded-full shrink-0">
                                  {count}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Pie de acción rápido */}
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            openDayDrawer(day, 'Todos');
                          }}
                          className="mt-auto w-full flex items-center justify-between px-1.5 py-0.5 rounded-md text-[10px] font-bold text-[#00205B] bg-slate-100/90 hover:bg-[#00205B] hover:text-white transition-colors shrink-0 print:hidden"
                        >
                          <span>Ver todos ({totalCount})</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Trailing Blanks */}
            {trailingBlanks.map(blank => (
              <div key={`trailing-${blank}`} className="bg-slate-50/70 h-full min-h-0 print:hidden" />
            ))}
          </div>

          {/* Modal de Confirmación para crear operativo */}
          {mounted && confirmDateModal.isOpen && createPortal(
            <div
              className="fixed inset-0 z-[100] flex items-center justify-center bg-[#00205B]/40 backdrop-blur-sm p-4"
              onClick={() => setConfirmDateModal({ isOpen: false, date: null })}
            >
              <div
                className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-in fade-in zoom-in-95 duration-200"
                onClick={e => e.stopPropagation()}
              >
                <div className="p-8 text-center">
                  <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mx-auto mb-4 text-[#00205B]">
                    <Calendar className="w-8 h-8" />
                  </div>
                  <h3 className="text-xl font-black text-[#00205B] mb-2 tracking-tight">¿Registrar operativo?</h3>
                  <p className="text-sm text-gray-600 mb-6 font-medium">
                    Has seleccionado el día:<br />
                    <strong className="text-base text-gray-900 mt-1 block">
                      {formatDateLabel(confirmDateModal.date)}
                    </strong>
                  </p>
                  <div className="flex gap-3">
                    <button
                      onClick={() => setConfirmDateModal({ isOpen: false, date: null })}
                      className="flex-1 py-3 rounded-xl border-2 border-gray-100 text-gray-600 font-bold hover:bg-gray-50 hover:text-gray-900 transition-colors"
                    >
                      No
                    </button>
                    <button
                      onClick={() => {
                        openModal('create', false, null, confirmDateModal.date);
                        setConfirmDateModal({ isOpen: false, date: null });
                      }}
                      className="flex-1 py-3 rounded-xl bg-[#FE5000] text-white font-bold hover:bg-[#e04700] transition-colors shadow-md"
                    >
                      Sí, Registrar
                    </button>
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )}

          {/* Panel Lateral Deslizable (Day Drawer) */}
          {mounted && drawerState.isOpen && createPortal(
            <div
              className="fixed inset-0 z-[100] flex justify-end bg-[#00205B]/25 backdrop-blur-[2px] animate-in fade-in duration-150"
              onClick={() => setDrawerState(prev => ({ ...prev, isOpen: false }))}
            >
              <div
                className="bg-white w-full max-w-md h-full shadow-2xl flex flex-col border-l border-slate-200 animate-in slide-in-from-right duration-200"
                onClick={e => e.stopPropagation()}
              >
                {/* Header del Drawer */}
                <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/80 flex items-start justify-between gap-3 shrink-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#FE5000] uppercase tracking-wider mb-0.5">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Detalle del Día</span>
                    </div>
                    <h3 className="text-lg font-black text-[#00205B] leading-tight truncate">
                      {formatFullDayLabel(drawerState.dateStr)}
                    </h3>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      {drawerDayEvents.length} operativo{drawerDayEvents.length === 1 ? '' : 's'} programado{drawerDayEvents.length === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => {
                        const dateToCreate = drawerState.dateStr;
                        setDrawerState(prev => ({ ...prev, isOpen: false }));
                        openModal('create', false, null, dateToCreate);
                      }}
                      className="flex items-center gap-1 px-3 py-1.5 bg-[#FE5000] text-white rounded-xl text-xs font-bold hover:bg-[#e04700] transition-colors shadow-sm"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Nuevo</span>
                    </button>
                    <button
                      onClick={() => setDrawerState(prev => ({ ...prev, isOpen: false }))}
                      className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-xl transition-colors"
                      title="Cerrar panel"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Buscador y Filtros Rápidos por Categoría */}
                <div className="px-5 py-3 border-b border-slate-100 space-y-2.5 bg-white shrink-0">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={drawerSearch}
                      onChange={e => setDrawerSearch(e.target.value)}
                      placeholder="Buscar por nombre, ubicación o agencia..."
                      className="w-full pl-9 pr-8 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00205B]/20 focus:border-[#00205B] transition-all"
                    />
                    {drawerSearch && (
                      <button
                        onClick={() => setDrawerSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      onClick={() => setDrawerTypeFilter('Todos')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                        drawerTypeFilter === 'Todos'
                          ? 'bg-[#00205B] text-white shadow-sm'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Todos ({drawerDayEvents.length})
                    </button>
                    {EVENT_TYPE_ORDER.map(type => {
                      const count = drawerCountsByType[type];
                      if (count === 0) return null;
                      const style = getEventStyle(type);
                      const isActive = drawerTypeFilter === type;
                      return (
                        <button
                          key={type}
                          onClick={() => setDrawerTypeFilter(type)}
                          className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                            isActive
                              ? `${style.bg} text-white shadow-sm`
                              : `${style.softBg} ${style.softText} hover:brightness-95`
                          }`}
                        >
                          {style.icon}
                          <span>{style.shortLabel} ({count})</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Lista de Operativos del Día */}
                <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-slate-50/40">
                  {filteredDrawerEvents.length === 0 ? (
                    <div className="text-center py-12 px-4">
                      <p className="text-sm font-bold text-slate-500">No se encontraron operativos</p>
                      <p className="text-xs text-slate-400 mt-1">
                        Intenta ajustar el filtro o la búsqueda.
                      </p>
                    </div>
                  ) : (
                    filteredDrawerEvents.map(event => {
                      const style = getEventStyle(event.type);
                      const statusBadge = getStatusBadge(event.status);
                      return (
                        <button
                          key={`drawer-${event.id}`}
                          onClick={() => {
                            setDrawerState(prev => ({ ...prev, isOpen: false }));
                            openModal('menu', false, event.id);
                          }}
                          className="w-full text-left bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md hover:border-slate-300 hover:-translate-y-0.5 transition-all flex flex-col gap-2 relative overflow-hidden group"
                        >
                          {/* Acento de color izquierdo */}
                          <div
                            className="absolute left-0 top-0 bottom-0 w-1.5"
                            style={{ backgroundColor: style.solid }}
                          />

                          <div className="pl-2 flex items-start justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${style.softBg} ${style.softText}`}
                            >
                              {style.icon}
                              {event.type}
                            </span>
                            {event.status && (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusBadge.cls}`}
                              >
                                {statusBadge.icon}
                                {event.status}
                              </span>
                            )}
                          </div>

                          <div className="pl-2">
                            <h4 className="font-bold text-sm text-slate-800 group-hover:text-[#00205B] leading-snug">
                              {event.eventName}
                            </h4>
                            {(event.location || event.state) && (
                              <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium mt-1">
                                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span className="truncate">
                                  {[event.location, event.state].filter(Boolean).join(' • ')}
                                </span>
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>,
            document.body
          )}
        </div>
      </div>
    </>
  );
}
