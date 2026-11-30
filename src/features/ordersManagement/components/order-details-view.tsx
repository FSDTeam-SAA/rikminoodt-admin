"use client"

import * as React from "react"
import Link from "next/link"
import {
  ChevronLeft,
  ChevronDown,
  Check,
  Save,
  BookOpen,
  Eye,
  FileText,
  Printer,
  RefreshCw,
  ExternalLink,
  AlertTriangle,
  Loader2,
} from "lucide-react"
import {
  useOrder,
  useSendToPrinter,
  useSyncPrinterStatus,
  useUpdateOrderStatus,
} from "../hooks"
import { OrderItem } from "../types"
import { findOrderById, ordersApi } from "../api"
import { toast } from "sonner"
import { BookReaderModal } from "@/features/userManagement/components/book-reader-modal"
import { CustomerAvatar } from "@/components/shared/customer-avatar"

interface OrderDetailsViewProps {
  orderId?: string
}

const statusOptions: Array<OrderItem["status"]> = [
  "Pending",
  "Printing",
  "Shipped",
  "Delivered",
]

export function OrderDetailsView({ orderId = "ORD-258" }: OrderDetailsViewProps) {
  const { data: order, isLoading, isError, error } = useOrder(orderId)

  const fallbackOrder = React.useMemo(() => findOrderById(orderId), [orderId])
  const activeOrder: OrderItem = order || fallbackOrder

  const [currentStatus, setCurrentStatus] = React.useState<OrderItem["status"]>(
    activeOrder.status || "Printing"
  )
  const [dropdownOpen, setDropdownOpen] = React.useState(false)
  const [isReaderOpen, setIsReaderOpen] = React.useState(false)
  const [readerInitialPage, setReaderInitialPage] = React.useState<number>(1)
  const [previewingFile, setPreviewingFile] = React.useState<"cover" | "content" | null>(null)
  const [previewError, setPreviewError] = React.useState<string>("")
  const [previewFallback, setPreviewFallback] = React.useState<{
    file: "cover" | "content"
    url: string
  } | null>(null)
  const [sendError, setSendError] = React.useState<string>("")
  const [syncError, setSyncError] = React.useState<string>("")
  const [failedPreviewPages, setFailedPreviewPages] = React.useState<Record<string, boolean>>({})

  React.useEffect(() => {
    setFailedPreviewPages({})
  }, [activeOrder.id, activeOrder._id])

  React.useEffect(() => {
    return () => {
      if (previewFallback?.url) {
        URL.revokeObjectURL(previewFallback.url)
      }
    }
  }, [previewFallback])

  React.useEffect(() => {
    if (activeOrder.status) {
      setCurrentStatus(activeOrder.status)
    }
  }, [activeOrder.status])

  const dropdownRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  const updateStatusMutation = useUpdateOrderStatus()
  const sendToPrinterMutation = useSendToPrinter()
  const syncPrinterMutation = useSyncPrinterStatus()

  const targetOrderId = activeOrder._id || activeOrder.id
  const selectableStatusOptions: Array<OrderItem["status"]> = ["Delivered"]

  const handleStatusSelect = (status: OrderItem["status"]) => {
    setCurrentStatus(status)
    setDropdownOpen(false)
  }

  const handleUpdateStatus = () => {
    if (currentStatus !== "Delivered" || activeOrder.status === "Delivered") return
    updateStatusMutation.mutate(
      { orderId: targetOrderId, status: "Delivered" },
      {
        onSuccess: () => {
          toast.success("Order Status Updated", {
            description: `Order ${activeOrder.id} status is now Delivered.`,
          })
        },
        onError: (err: any) => {
          toast.error(
            err?.response?.data?.message || "Failed to update order status on backend"
          )
        },
      }
    )
  }

  const handlePreviewPdf = async (file: "cover" | "content") => {
    if (previewingFile) return
    setPreviewError("")
    setPreviewingFile(file)
    try {
      const blob = await ordersApi.previewPrintPdf(targetOrderId, file)
      const url = URL.createObjectURL(blob)
      setPreviewFallback((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url)
        return { file, url }
      })
      window.open(url, "_blank", "noopener,noreferrer")
    } catch (err: any) {
      const message = err?.message || `Failed to preview ${file} PDF`
      setPreviewError(message)
      toast.error(message)
    } finally {
      setPreviewingFile(null)
    }
  }

  const handleSendToPrinter = () => {
    if (sendToPrinterMutation.isPending) return
    setSendError("")
    sendToPrinterMutation.mutate(targetOrderId, {
      onSuccess: (res) => {
        toast.success(res.message || "Sent to printer")
      },
      onError: (err: any) => {
        const message = err?.message || "Failed to send order to printer"
        setSendError(message)
        toast.error(message)
      },
    })
  }

  const handleSyncPrinter = () => {
    if (syncPrinterMutation.isPending) return
    setSyncError("")
    syncPrinterMutation.mutate(targetOrderId, {
      onSuccess: (res) => {
        toast.success(res.message || "Printer status refreshed")
      },
      onError: (err: any) => {
        const message = err?.message || "Failed to refresh printer status"
        setSyncError(message)
        toast.error(message)
      },
    })
  }

  // Real book pages from backend API or book cover
  const bookPages = activeOrder.bookPages && activeOrder.bookPages.length > 0
    ? activeOrder.bookPages
    : [
      {
        pageNumber: 1,
        text: "",
        imageUrl: activeOrder.bookCover || "/books/noah.jpg",
      },
    ]

  // Tracking Order Progress configuration
  const steps = [
    { key: "Pending", label: "Payment pending", widthPercent: 0 },
    { key: "Printing", label: "Printing", widthPercent: 33 },
    { key: "Shipped", label: "Shipped", widthPercent: 66 },
    { key: "Delivered", label: "Delivered", widthPercent: 100 },
  ]

  const activeIndex = steps.findIndex((s) => s.key === currentStatus)
  const currentStepIndex = activeIndex >= 0 ? activeIndex : 1

  const isPaidOrder =
    activeOrder.rawStatus === "PRINTING" ||
    activeOrder.rawStatus === "SHIPPED" ||
    activeOrder.rawStatus === "DELIVERED" ||
    Boolean(activeOrder.paidAt)
  const isUploadedToPrinter = Boolean(activeOrder.printFilesUploadedAt)
  const canSendToPrinter = activeOrder.rawStatus === "PRINTING" && !isUploadedToPrinter
  const printerErrorMessage = activeOrder.printApiError || sendError
  const formatDateTime = (value?: string) => {
    if (!value) return "N/A"
    const d = new Date(value)
    if (isNaN(d.getTime())) return value
    return d.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  if (isLoading && !order) {
    return (
      <div className="w-full py-20 flex flex-col items-center justify-center gap-3 text-slate-500 font-['Nunito_Sans']">
        <Loader2 className="w-7 h-7 animate-spin text-[#E88DA0]" />
        <span className="text-sm font-medium">Loading order details...</span>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 w-full font-['Nunito_Sans']">
      {isError && (
        <div className="w-full rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            {(error as any)?.message || "Could not load live order details."}
          </span>
        </div>
      )}
      {/* Top Header: Back Arrow + Order Details */}
      <div className="flex items-center gap-1">
        <Link
          href="/orders-management"
          className="w-9 h-9 -ml-1 rounded-lg flex items-center justify-center text-gray-900 hover:bg-slate-100 transition-colors cursor-pointer"
          aria-label="Back to Orders Management"
        >
          <ChevronLeft className="w-6 h-6 stroke-[2.5]" />
        </Link>
        <h1 className="text-gray-900 text-2xl font-bold tracking-tight">
          Order Details
        </h1>
      </div>

      {/* Customer Information Card */}
      <div className="w-full bg-white rounded-2xl p-6 border border-neutral-200/80 shadow-2xs flex flex-col gap-4">
        <div className="text-stone-900 text-lg font-bold">
          Customer Information
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {/* Avatar + Customer Name + Email */}
          <div className="flex items-center gap-4">
            <CustomerAvatar
              src={activeOrder.customerAvatar}
              name={activeOrder.customerName}
              size="lg"
            />
            <div className="flex flex-col justify-start items-start gap-0.5">
              <span className="text-gray-900 text-2xl font-semibold">
                {activeOrder.customerName || "Customer"}
              </span>
              <span className="text-slate-400 text-sm font-normal">
                {activeOrder.email || "N/A"}
              </span>
            </div>
          </div>

          {/* Member Since info */}
          <div className="flex items-center gap-2 text-base">
            <span className="text-slate-400 font-normal">Member Since:</span>
            <span className="text-gray-900 font-semibold">
              {activeOrder.memberSince || "10/19/2026"}
            </span>
          </div>
        </div>
      </div>

      {/* Tracking Order Container */}
      <div className="w-full bg-white rounded-2xl p-6 border border-neutral-200/80 shadow-2xs flex flex-col gap-6">
        <div className="text-gray-900 text-xl font-semibold">
          Tracking Order
        </div>

        {/* Progress Timeline Tracker */}
        <div className="w-full flex flex-col gap-3 py-2 px-4 sm:px-8">
          {/* Tracker Nodes & Connecting Line */}
          <div className="relative w-full flex items-center justify-between">
            {/* Background Base Bar */}
            <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-1.5 bg-gray-200 rounded-full z-0" />

            {/* Filled Progress Bar */}
            <div
              className="absolute left-0 top-1/2 -translate-y-1/2 h-1.5 bg-[#A3E7C9] rounded-full z-0 transition-all duration-300"
              style={{
                width: `${(currentStepIndex / (steps.length - 1)) * 100}%`,
              }}
            />

            {/* Step Nodes */}
            {steps.map((step, idx) => {
              const isPast = idx < currentStepIndex
              const isCurrent = idx === currentStepIndex

              return (
                <div
                  key={step.key}
                  className="relative z-10 flex flex-col items-center"
                >
                  {isCurrent ? (
                    /* Active Glowing Blue Concentric Ring */
                    <div className="w-7 h-7 p-1 bg-blue-400/20 rounded-full flex items-center justify-center">
                      <div className="w-5 h-5 p-1 bg-blue-400 rounded-full flex items-center justify-center">
                        <div className="w-2.5 h-2.5 bg-[#38BDF8] rounded-full" />
                      </div>
                    </div>
                  ) : isPast ? (
                    /* Completed Step */
                    <div className="w-5 h-5 bg-emerald-500 rounded-full flex items-center justify-center shadow-2xs">
                      <Check className="w-3 h-3 text-white stroke-[3]" />
                    </div>
                  ) : (
                    /* Inactive Step */
                    <div className="w-5 h-5 bg-neutral-300 rounded-full" />
                  )}
                </div>
              )
            })}
          </div>

          {/* Step Labels below */}
          <div className="w-full flex items-center justify-between text-xs pt-1">
            {steps.map((step, idx) => {
              const isCurrent = idx === currentStepIndex
              return (
                <div
                  key={`label-${step.key}`}
                  className={`text-center font-normal transition-colors ${isCurrent
                    ? "text-blue-500 font-semibold"
                    : "text-slate-400"
                    }`}
                  style={{ width: "90px" }}
                >
                  {step.label}
                </div>
              )
            })}
          </div>
        </div>

        {/* Inner Panel: Book Display + Order Details */}
        <div className="w-full p-4 sm:p-6 bg-neutral-50 rounded-2xl flex flex-col lg:flex-row items-center justify-between gap-6 border border-neutral-100">
          {/* Left Book Display on Wooden Shelf */}
          <div className="w-full lg:w-72 flex flex-col items-center justify-center shrink-0">
            <div
              className="relative flex items-center justify-center group cursor-pointer"
              onClick={() => setIsReaderOpen(true)}
              title="Click to open Flipbook Reader"
            >
              {/* 3D Spine Gradient on left */}
              <div className="w-2.5 h-72 bg-gradient-to-l from-gray-200 to-stone-400 border border-slate-300/60 rounded-l-[2px] shadow-sm shrink-0" />
              {/* Book Cover Image */}
              <div className="relative w-52 h-72 overflow-hidden rounded-r-[3px] shadow-md border-y border-r border-slate-300/60 bg-stone-100">
                <img
                  src={activeOrder.bookCover || "/books/noah.jpg"}
                  alt={activeOrder.bookTitle || "Storybook"}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-stone-900/50 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col items-center justify-center gap-2 text-white">
                  <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-xs flex items-center justify-center">
                    <BookOpen className="w-5 h-5 text-white" />
                  </div>
                  <span className="text-xs font-bold uppercase tracking-wider">
                    Read Book
                  </span>
                </div>
              </div>
            </div>
            {/* Wooden Shelf Ledge */}
            <div className="w-64 h-2.5 bg-[#D99B69] rounded-[3px] shadow-[inset_0px_2px_4px_0px_rgba(0,0,0,0.25)] border-t border-[#C08552] mt-0.5" />
            <p className="text-xs font-semibold text-slate-700 mt-2 text-center truncate max-w-[240px]">
              {activeOrder.bookTitle}
            </p>
          </div>

          {/* Right White Details Box */}
          <div className="w-full flex-1 px-6 py-5 bg-white rounded-3xl border border-slate-200/90 shadow-2xs flex flex-col gap-4">
            {/* Current Status selector & Update Status Button */}
            <div className="flex flex-col gap-2.5">
              <div className="text-stone-900 text-base font-semibold">
                Current Status
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                {/* Dropdown Container */}
                <div ref={dropdownRef} className="relative flex-1">
                  <button
                    type="button"
                    onClick={() => setDropdownOpen((prev) => !prev)}
                    className="w-full h-12 px-3.5 py-2 bg-white rounded-lg border border-orange-500/20 hover:border-orange-500/40 focus:border-[#E88DA0] flex items-center justify-between text-stone-900 text-base font-normal transition-colors cursor-pointer"
                  >
                    <span>{currentStatus}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-stone-900 transition-transform ${dropdownOpen ? "rotate-180" : ""
                        }`}
                    />
                  </button>

                  {/* Dropdown Menu */}
                  {dropdownOpen && (
                    <div className="absolute top-full left-0 mt-1 w-full sm:w-48 bg-white rounded-xl shadow-lg border border-slate-200 p-1.5 z-30 flex flex-col gap-1">
                      {selectableStatusOptions.map((option) => {
                        const isSelected = currentStatus === option
                        return (
                          <button
                            key={option}
                            type="button"
                            onClick={() => handleStatusSelect(option)}
                            className={`w-full px-3 py-2 text-left text-sm rounded-lg transition-colors cursor-pointer font-medium ${isSelected
                              ? "bg-[#E88DA0] text-white shadow-xs font-semibold"
                              : "text-gray-700 hover:bg-slate-50 hover:text-gray-900"
                              }`}
                          >
                            {option}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>

                {/* Update Status Button */}
                <button
                  type="button"
                  disabled={
                    updateStatusMutation.isPending ||
                    !isPaidOrder ||
                    activeOrder.status === "Delivered" ||
                    currentStatus !== "Delivered"
                  }
                  onClick={handleUpdateStatus}
                  className="h-12 px-5 hover:bg-[#E88DA0] bg-[#DE778C] text-white rounded-lg border-l-2 border-[#E88DA0] font-semibold text-base sm:text-lg flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs active:scale-[0.99] shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {updateStatusMutation.isPending ? (
                    <Loader2 className="w-5 h-5 text-white animate-spin" />
                  ) : (
                    <Save className="w-5 h-5 text-white" />
                  )}
                  <span>Update Status</span>
                </button>
              </div>
              <p className="text-xs text-slate-500">
                Only Delivered can be set manually. All other statuses are maintained automatically by the print shop.
              </p>
            </div>



            {/* Order Details Key-Value Rows */}
            <div className="flex flex-col divide-y divide-stone-200/80 pt-1">


              <div className="py-3 flex items-center justify-between text-base">
                <span className="text-stone-900 font-semibold">Name:</span>
                <span className="text-slate-600 font-normal">
                  {activeOrder.customerName || activeOrder.name || "N/A"}
                </span>
              </div>


              {/* Order ID */}
              <div className="py-3 flex items-center justify-between text-base">
                <span className="text-stone-900 font-semibold">Order ID:</span>
                <span className="text-slate-600 font-normal">
                  {activeOrder.id || "ORD-000"}
                </span>
              </div>

              {/* Order Date */}
              <div className="py-3 flex items-center justify-between text-base">
                <span className="text-stone-900 font-semibold">Order date:</span>
                <span className="text-slate-600 font-normal">
                  {activeOrder.orderDate || "N/A"}
                </span>
              </div>

              {/* Delivery Address */}
              <div className="py-3 flex items-start justify-between text-base gap-4">
                <span className="text-stone-900 font-semibold shrink-0">
                  Delivery address:
                </span>
                <span className="text-slate-600 font-normal text-right">
                  {activeOrder.shippingAddress
                    ? `${activeOrder.shippingAddress.street}, ${activeOrder.shippingAddress.city}, ${activeOrder.shippingAddress.state} ${activeOrder.shippingAddress.zip}, ${activeOrder.shippingAddress.country}`
                    : "N/A"}
                </span>
              </div>

              {/* Quantity */}
              <div className="py-3 flex items-center justify-between text-base">
                <span className="text-stone-900 font-semibold">Quantity:</span>
                <span className="text-slate-600 font-normal">
                  {activeOrder.copies || 1} Copies
                </span>
              </div>

              {/* Gift box */}
              <div className="py-3 flex items-center justify-between text-base">
                <span className="text-stone-900 font-semibold">Gift box:</span>
                <span className="text-slate-600 font-normal">
                  {activeOrder.giftBox
                    ? `Yes${activeOrder.giftBoxFee ? ` (€${Number(activeOrder.giftBoxFee).toFixed(2)})` : ""}`
                    : "No"}
                </span>
              </div>

              {/* Shipping fee */}
              {typeof activeOrder.shippingFee === "number" && activeOrder.shippingFee > 0 && (
                <div className="py-3 flex items-center justify-between text-base">
                  <span className="text-stone-900 font-semibold">Shipping fee:</span>
                  <span className="text-slate-600 font-normal">
                    €{Number(activeOrder.shippingFee).toFixed(2)}
                  </span>
                </div>
              )}

              {/* Total Amount */}
              <div className="py-3 flex items-center justify-between text-base">
                <span className="text-stone-900 font-semibold">Total amount:</span>
                <span className="text-stone-900 font-semibold text-lg">
                  {activeOrder.amount ? activeOrder.amount.replace(/^\$/, "€") : "€0.00"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Print shop panel */}
      <div className="w-full bg-white rounded-2xl p-6 border border-neutral-200/80 shadow-2xs flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FFF1F4] text-[#DE778C] flex items-center justify-center">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-stone-900 text-lg font-bold">Print shop</h2>
              <p className="text-slate-400 text-sm">
                Preview print PDFs, send order for production, and track printer status.
              </p>
            </div>
          </div>

          {/* Printer status badge */}
          <div>
            {!isUploadedToPrinter ? (
              <span className="inline-flex items-center px-3 py-1 rounded-lg text-sm font-medium bg-slate-100 text-slate-600 border border-slate-200">
                Not sent
              </span>
            ) : activeOrder.printApiStatus === "Shipped" ? (
              <span className="inline-flex items-center px-3 py-1 rounded-lg text-sm font-medium bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                Shipped
              </span>
            ) : activeOrder.printApiStatus === "Cancelled" ? (
              <span className="inline-flex items-center px-3 py-1 rounded-lg text-sm font-medium bg-red-500/10 text-red-600 border border-red-500/20">
                Cancelled
              </span>
            ) : (
              <span className="inline-flex items-center px-3 py-1 rounded-lg text-sm font-medium bg-blue-500/10 text-blue-600 border border-blue-500/20">
                {activeOrder.printApiStatus || "At printer"}
              </span>
            )}
          </div>
        </div>

        {/* Cancelled warning */}
        {activeOrder.printApiStatus === "Cancelled" && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 flex items-center gap-2.5"
          >
            <AlertTriangle className="w-5 h-5 shrink-0 text-red-600" />
            <span className="font-semibold">
              Cancelled by the print shop — needs follow-up
            </span>
          </div>
        )}

        {/* Halfway send failure error box + Retry send */}
        {!isUploadedToPrinter && printerErrorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 text-sm text-red-700">
              <AlertTriangle className="w-5 h-5 shrink-0 text-red-600 mt-0.5" />
              <div>
                <p className="font-semibold">Send to printer failed</p>
                <p className="mt-0.5 break-words">{printerErrorMessage}</p>
              </div>
            </div>
            {canSendToPrinter && (
              <button
                type="button"
                disabled={sendToPrinterMutation.isPending}
                onClick={handleSendToPrinter}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shrink-0"
              >
                {sendToPrinterMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Retrying…</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>Retry send</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}

        {/* Sync error box */}
        {syncError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700 flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{syncError}</span>
          </div>
        )}

        {/* Preview error box */}
        {previewError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700 flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{previewError}</span>
          </div>
        )}

        {/* Print metadata when sent (or partially created) */}
        {(isUploadedToPrinter || activeOrder.printApiOrderId) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl bg-neutral-50 border border-neutral-100 p-4 text-sm">
            <div>
              <span className="block text-xs text-slate-400 font-medium">Print API Order ID</span>
              <span className="font-mono font-semibold text-stone-900">
                {activeOrder.printApiOrderId || "N/A"}
              </span>
            </div>
            <div>
              <span className="block text-xs text-slate-400 font-medium">Printer Status</span>
              <span className="font-semibold text-stone-900">
                {activeOrder.printApiStatus || "N/A"}
              </span>
            </div>
            <div>
              <span className="block text-xs text-slate-400 font-medium">Sent At</span>
              <span className="font-semibold text-stone-900">
                {formatDateTime(activeOrder.printApiSentAt)}
              </span>
            </div>
            <div>
              <span className="block text-xs text-slate-400 font-medium">Order Status / Pages</span>
              <span className="font-semibold text-stone-900">
                {activeOrder.rawStatus || activeOrder.status}
                {activeOrder.printPageCount ? ` • ${activeOrder.printPageCount} pages` : ""}
              </span>
            </div>
          </div>
        )}

        {/* Tracking link when shipped */}
        {activeOrder.trackingUrl && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-sm text-emerald-900">
              <span className="font-semibold">Tracking link: </span>
              <span className="break-all font-mono text-xs sm:text-sm">
                {activeOrder.trackingUrl}
              </span>
            </div>
            <a
              href={activeOrder.trackingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors shrink-0"
            >
              <span>Open tracking</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        )}

        {/* Action buttons */}
        {!isPaidOrder ? (
          <p className="text-sm text-slate-500">
            Print preview and printer actions become available once this order is paid.
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={previewingFile !== null}
              onClick={() => void handlePreviewPdf("cover")}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-stone-900 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {previewingFile === "cover" ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#DE778C]" />
                  <span>Building cover PDF…</span>
                </>
              ) : (
                <>
                  <FileText className="w-4 h-4 text-[#DE778C]" />
                  <span>Preview cover</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={previewingFile !== null}
              onClick={() => void handlePreviewPdf("content")}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-stone-900 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {previewingFile === "content" ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#DE778C]" />
                  <span>Building pages PDF…</span>
                </>
              ) : (
                <>
                  <BookOpen className="w-4 h-4 text-[#DE778C]" />
                  <span>Preview pages</span>
                </>
              )}
            </button>

            {canSendToPrinter && !activeOrder.printApiError && (
              <button
                type="button"
                disabled={sendToPrinterMutation.isPending}
                onClick={handleSendToPrinter}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#DE778C] hover:bg-[#CF6277] text-white text-sm font-semibold transition-colors cursor-pointer shadow-xs disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {sendToPrinterMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sending to printer…</span>
                  </>
                ) : (
                  <>
                    <Printer className="w-4 h-4" />
                    <span>Send to printer</span>
                  </>
                )}
              </button>
            )}

            {isUploadedToPrinter && (
              <button
                type="button"
                disabled={syncPrinterMutation.isPending}
                onClick={handleSyncPrinter}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer shadow-xs disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <RefreshCw
                  className={`w-4 h-4 ${syncPrinterMutation.isPending ? "animate-spin" : ""}`}
                />
                <span>
                  {syncPrinterMutation.isPending ? "Refreshing…" : "Refresh printer status"}
                </span>
              </button>
            )}
          </div>
        )}

        {previewFallback && (
          <div className="text-xs text-slate-500">
            Generated {previewFallback.file} PDF ready:{" "}
            <a
              href={previewFallback.url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#DE778C] underline underline-offset-2"
            >
              Open {previewFallback.file} PDF in new tab
            </a>
          </div>
        )}
      </div>

      {/* Book Preview Section with Real Pages */}
      <div className="w-full p-6 bg-white rounded-2xl border border-neutral-200/80 shadow-2xs flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col justify-start items-start gap-0.5">
            <div className="text-stone-900 text-lg font-bold">Book Preview</div>
            <div className="text-slate-400 text-sm font-normal">
              Sample pages from &ldquo;{activeOrder.bookTitle}&rdquo;
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setReaderInitialPage(1)
              setIsReaderOpen(true)
            }}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#DE778C] hover:bg-[#CF6277] text-white text-sm font-semibold transition-all shadow-xs cursor-pointer self-start sm:self-auto"
          >
            <BookOpen className="w-4 h-4" />
            <span>Open Flipbook Reader</span>
          </button>
        </div>

        {/* Real Book Pages Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3.5">
          {bookPages.map((p, idx) => {
            const pageNum = p.pageNumber || idx + 1
            const pageKey = `${pageNum}-${idx}`
            const hasImage = Boolean(p.imageUrl && p.imageUrl.trim()) && !failedPreviewPages[pageKey]
            const fallbackText =
              p.text?.trim() ||
              (p.kind === "welcome" ? activeOrder.bookForeword?.trim() : "") ||
              (p.kind === "finalMessage" ? activeOrder.bookBackCoverText?.trim() : "") ||
              activeOrder.bookTitle ||
              "Storybook Page"
            const pageHeading =
              p.title?.trim() ||
              (p.kind === "welcome"
                ? "Foreword"
                : p.kind === "finalMessage"
                  ? "The End"
                  : "")

            return (
              <div
                key={pageKey}
                className="flex flex-col items-center group cursor-pointer"
                title={`Page ${pageNum}: Click to read in Flipbook`}
                onClick={() => {
                  setReaderInitialPage(pageNum)
                  setIsReaderOpen(true)
                }}
              >
                <div className="relative w-full aspect-[2/3] max-h-44 rounded-[5px] overflow-hidden shadow-2xs border border-slate-200/80 group-hover:-translate-y-1.5 transition-all duration-200 bg-stone-100">
                  {hasImage ? (
                    <img
                      src={p.imageUrl}
                      alt={`Page ${pageNum}`}
                      onError={() =>
                        setFailedPreviewPages((prev) => ({ ...prev, [pageKey]: true }))
                      }
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="relative flex h-full w-full flex-col items-center justify-center bg-[linear-gradient(165deg,#FFFDF9_0%,#FFF4E8_100%)] p-2.5 text-center select-none">
                      {/* Miniature storybook corner accents */}
                      <span aria-hidden="true" className="pointer-events-none absolute -left-3 -top-3 size-8 rounded-full border border-dashed border-[#88B6CF]/70" />
                      <span aria-hidden="true" className="pointer-events-none absolute right-2 top-2 text-[9px] text-[#F5B44C]">★</span>
                      <span aria-hidden="true" className="pointer-events-none absolute left-2.5 bottom-6 size-1.5 rounded-full bg-[#F6A291]/80" />
                      <span aria-hidden="true" className="pointer-events-none absolute right-3 top-6 size-1.5 rounded-full bg-[#BCCABB]/90" />

                      <div className="relative z-10 flex w-full flex-col items-center gap-1 rounded border border-[#EFE2D3]/90 bg-white/75 px-2 py-2.5 shadow-[0_1px_4px_rgba(81,39,74,0.05)]">
                        {pageHeading && (
                          <span className="font-serif text-[8px] font-bold uppercase tracking-wider text-[#B75E78] line-clamp-1">
                            {pageHeading}
                          </span>
                        )}
                        <p className="font-serif text-[8px] leading-[1.35] text-[#4A3D4C] line-clamp-6">
                          {fallbackText}
                        </p>
                      </div>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-stone-900/50 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col items-center justify-center gap-1 text-white">
                    <Eye className="w-5 h-5 text-white" />
                    <span className="text-[10px] font-bold uppercase">Read</span>
                  </div>
                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-xs bg-black/65 text-[10px] text-white font-semibold">
                    Page {pageNum}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Fullscreen Interactive Flipbook Reader */}
      <BookReaderModal
        isOpen={isReaderOpen}
        onClose={() => setIsReaderOpen(false)}
        initialPageNumber={readerInitialPage}
        book={{
          id: activeOrder.bookId || activeOrder.id,
          _id: activeOrder.bookId,
          title: activeOrder.bookTitle,
          cover: activeOrder.bookCover || "",
          coverImageUrl: activeOrder.bookCover || "",
          status: activeOrder.status,
          creatorName: activeOrder.bookCreatorName,
          foreword: activeOrder.bookForeword,
          backCoverText: activeOrder.bookBackCoverText,
          font: activeOrder.bookFont,
          titlePosition: activeOrder.bookTitlePosition,
          language: activeOrder.bookLanguage,
          pdfUrl: activeOrder.pdfUrl,
          pages: bookPages.map((p, idx) => ({
            pageNumber: p.pageNumber || idx + 1,
            text: p.text || "",
            imageUrl: p.imageUrl,
            kind: p.kind,
            storyPageNumber: p.storyPageNumber,
            title: p.title,
          })),
        }}
        orders={[
          {
            id: activeOrder.id,
            bookTitle: activeOrder.bookTitle,
            orderDate: activeOrder.orderDate,
            amount: activeOrder.amount,
            copies: activeOrder.copies || 1,
            status: activeOrder.status,
          },
        ]}
      />
    </div>
  )
}

export default OrderDetailsView
