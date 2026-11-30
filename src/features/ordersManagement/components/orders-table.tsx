"use client"

import * as React from "react"
import Link from "next/link"
import { Search, ChevronLeft, ChevronRight, Loader2, Trash2, Eye } from "lucide-react"
import { useOrders, useDeleteOrder } from "../hooks"
import { OrderItem, OrderStatus } from "../types"
import { useDebounce } from "@/hooks/use-debounce"
import { toast } from "sonner"
import { DeleteOrderModal } from "./delete-order-modal"
import { CustomerAvatar } from "@/components/shared/customer-avatar"

const statusTabs: OrderStatus[] = [
  "All",
  "Delivered",
  "Shipped",
  "Printing",
  "Pending",
]

const formatDate = (dateStr?: string) => {
  if (!dateStr) return "N/A"
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return dateStr
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })
}

export function OrdersTable() {
  const [searchTerm, setSearchTerm] = React.useState("")
  const [selectedStatus, setSelectedStatus] = React.useState<OrderStatus>("All")
  const [currentPage, setCurrentPage] = React.useState(1)

  const debouncedSearch = useDebounce(searchTerm, 250)

  const { data, isLoading } = useOrders({
    search: debouncedSearch,
    status: selectedStatus,
    page: currentPage,
  })

  const deleteOrderMutation = useDeleteOrder()
  const [orderToDelete, setOrderToDelete] = React.useState<OrderItem | null>(null)

  const orders = data?.orders || []
  const totalResults = data?.total ?? 0

  const handleOpenDeleteModal = (order: OrderItem, e: React.MouseEvent) => {
    e.stopPropagation()
    e.preventDefault()
    setOrderToDelete(order)
  }

  const handleConfirmDelete = () => {
    if (!orderToDelete) return
    const id = orderToDelete.id
    deleteOrderMutation.mutate(id, {
      onSuccess: () => {
        toast.success(`Order ${id} removed successfully`)
        setOrderToDelete(null)
      },
      onError: () => {
        toast.error("Failed to delete order. Please try again.")
      },
    })
  }

  const getStatusBadge = (status: OrderItem["status"]) => {
    switch (status) {
      case "Delivered":
        return (
          <span className="px-2.5 py-1 bg-emerald-500/10 text-emerald-500 rounded-lg text-sm font-normal border border-emerald-500/20">
            Delivered
          </span>
        )
      case "Pending":
        return (
          <span className="px-2.5 py-1 bg-amber-500/10 text-amber-500 rounded-lg text-sm font-normal border border-amber-500/20">
            Pending
          </span>
        )
      case "Shipped":
        return (
          <span className="px-2.5 py-1 bg-blue-500/10 text-blue-500 rounded-lg text-sm font-normal border border-blue-500/20">
            Shipped
          </span>
        )
      case "Printing":
        return (
          <span className="px-2.5 py-1 bg-purple-500/10 text-purple-500 rounded-lg text-sm font-normal border border-purple-500/20">
            Printing
          </span>
        )
      default:
        return (
          <span className="px-2.5 py-1 bg-slate-100 text-slate-600 rounded-lg text-sm font-normal">
            {status}
          </span>
        )
    }
  }

  const getPrinterBadge = (order: OrderItem) => {
    if (!order.printFilesUploadedAt) {
      return (
        <span className="px-2.5 py-1 bg-slate-100 text-slate-600 rounded-lg text-xs sm:text-sm font-normal border border-slate-200 whitespace-nowrap">
          Not sent
        </span>
      )
    }

    switch (order.printApiStatus) {
      case "Shipped":
        return (
          <span className="px-2.5 py-1 bg-emerald-500/10 text-emerald-600 rounded-lg text-xs sm:text-sm font-normal border border-emerald-500/20 whitespace-nowrap">
            Shipped
          </span>
        )
      case "Cancelled":
        return (
          <span className="px-2.5 py-1 bg-red-500/10 text-red-600 rounded-lg text-xs sm:text-sm font-normal border border-red-500/20 whitespace-nowrap">
            Cancelled
          </span>
        )
      case "Created":
      case "Processing":
      default:
        return (
          <span className="px-2.5 py-1 bg-blue-500/10 text-blue-600 rounded-lg text-xs sm:text-sm font-normal border border-blue-500/20 whitespace-nowrap">
            At printer
          </span>
        )
    }
  }

  return (
    <div className="flex flex-col gap-5 w-full font-['Nunito_Sans']">
      {/* Search Bar & Status Tabs Row */}
      <div className="w-full flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Search Input */}
        <div className="w-full sm:w-80 px-3.5 py-2.5 bg-white rounded-lg border border-slate-200/80 shadow-2xs flex items-center gap-2.5 transition-all focus-within:border-[#E88DA0] focus-within:ring-2 focus-within:ring-[#E88DA0]/20">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            placeholder="Search..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="flex-1 bg-transparent text-base text-gray-900 placeholder:text-slate-400 outline-none font-normal"
          />
        </div>

        {/* Status Filter Tabs matching Figma snippet */}
        <div className="bg-white rounded-lg p-1 border border-slate-200/60 shadow-2xs flex items-center gap-1.5 overflow-x-auto">
          {statusTabs.map((tab) => {
            const isActive = selectedStatus === tab
            return (
              <button
                key={tab}
                onClick={() => {
                  setSelectedStatus(tab)
                  setCurrentPage(1)
                }}
                className={`px-3 py-1.5 rounded-lg text-base font-medium transition-all cursor-pointer shrink-0 ${isActive
                  ? "bg-[#E88DA0] text-white shadow-xs font-semibold"
                  : "text-neutral-500 hover:text-gray-900 hover:bg-slate-50"
                  }`}
              >
                {tab}
              </button>
            )
          })}
        </div>
      </div>

      {/* Table Container matching Figma snippet and screenshot */}
      <div className="w-full bg-white rounded-lg border border-slate-100 shadow-[0px_1px_3px_0px_rgba(228,234,248,0.7)] overflow-x-auto">
        <div className="min-w-[1040px]">
          {/* Table Header */}
          <div className="w-full p-4 bg-white border-b border-[#E4EAF8] grid grid-cols-12 items-center text-stone-900 text-base lg:text-lg font-bold">
            <div className="col-span-1 text-left pl-2">Order date</div>
            <div className="col-span-1 text-left pl-2">Order Id</div>
            <div className="col-span-2 text-left pl-2">Customer Name</div>
            <div className="col-span-2 text-center">Email Address</div>
            <div className="col-span-2 text-center">Book Title</div>
            <div className="col-span-1 text-center">Amount</div>
            <div className="col-span-1 text-center">Order Status</div>
            <div className="col-span-1 text-center">Printer</div>
            <div className="col-span-1 text-center">Action</div>
          </div>

          {/* Table Body Rows */}
          <div className="divide-y divide-slate-100/70">
            {isLoading ? (
              <div className="py-16 flex items-center justify-center gap-2 text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin text-[#E88DA0]" />
                <span>Loading orders...</span>
              </div>
            ) : orders.length === 0 ? (
              <div className="py-16 text-center text-slate-400 text-base">
                No orders found matching &ldquo;{searchTerm}&rdquo;
              </div>
            ) : (
              orders.map((order) => {
                const orderLink = `/orders-management/${order._id || order.id.toLowerCase()}`
                return (
                  <div
                    key={order._id || order.id}
                    className="w-full px-4 py-3.5 hover:bg-slate-50/60 transition-colors grid grid-cols-12 items-center text-base"
                  >
                    <div className="col-span-1 text-left pl-2 text-slate-700 text-sm font-normal">
                      {formatDate(order.createdAt || order.orderDate)}
                    </div>

                    {/* Order Id */}
                    <div className="col-span-1 text-left pl-2">
                      <Link
                        href={orderLink}
                        className="text-slate-900 font-semibold hover:text-[#E88DA0] transition-colors"
                      >
                        {order.id}
                      </Link>
                    </div>

                    {/* Customer Name with Avatar */}
                    <Link
                      href={orderLink}
                      className="col-span-2 flex items-center gap-3 pl-2 group cursor-pointer min-w-0"
                    >
                      <CustomerAvatar
                        src={order.customerAvatar}
                        name={order.customerName}
                        size="md"
                      />
                      <span className="text-zinc-800 font-normal truncate group-hover:text-[#E88DA0] transition-colors">
                        {order.customerName}
                      </span>
                    </Link>

                    {/* Email Address */}
                    <div className="col-span-2 text-center text-slate-900 font-normal truncate px-2">
                      {order.email}
                    </div>

                    {/* Book Title */}
                    <div className="col-span-2 text-center text-slate-900 font-normal truncate px-2">
                      {order.bookTitle}
                    </div>

                    {/* Amount */}
                    <div className="col-span-1 text-center text-slate-900 font-normal">
                      {order.amount ? order.amount.replace(/^\$/, "€") : "€0.00"}
                    </div>

                    {/* Order Status */}
                    <div className="col-span-1 flex justify-center items-center">
                      {getStatusBadge(order.status)}
                    </div>

                    {/* Printer Status */}
                    <div className="col-span-1 flex justify-center items-center">
                      {getPrinterBadge(order)}
                    </div>

                    {/* Action Icons */}
                    <div className="col-span-1 flex justify-center items-center gap-2">
                      {/* View / Eye Action Icon (blue) */}
                      <Link
                        href={orderLink}
                        className="w-6 h-6 bg-blue-400/10 hover:bg-blue-400/25 rounded-full flex items-center justify-center transition-all cursor-pointer group"
                        title={`View details of ${order.id}`}
                      >
                        <Eye className="w-3.5 h-3.5 text-indigo-500 group-hover:scale-110 transition-transform" />
                      </Link>

                      {/* Delete / Trash Action Icon (red) */}
                      <button
                        onClick={(e) => handleOpenDeleteModal(order, e)}
                        className="w-6 h-6 bg-red-500/10 hover:bg-red-500/25 rounded-full flex items-center justify-center transition-all cursor-pointer group"
                        title={`Delete order ${order.id}`}
                      >
                        <Trash2 className="w-3.5 h-3.5 text-red-500 group-hover:scale-110 transition-transform" />
                      </button>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>

      {/* Pagination Container matching Figma snippet */}
      <div className="w-full flex flex-col sm:flex-row items-center justify-between gap-4 py-2">
        <div className="text-neutral-400 text-base font-normal">
          Showing {orders.length > 0 ? (currentPage - 1) * 9 + 1 : 0} to{" "}
          {Math.min(currentPage * 9, totalResults)} of {totalResults} results
        </div>

        {/* Pagination Controls */}
        <div className="flex items-center gap-2">
          {/* Previous Page */}
          <button
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage <= 1}
            className="w-10 h-10 rounded-sm border border-neutral-300 hover:border-neutral-400 bg-white flex items-center justify-center text-neutral-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
            aria-label="Previous page"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          {Array.from({ length: Math.min(data?.totalPages || 1, 5) }, (_, i) => i + 1).map((pg) => (
            <button
              key={pg}
              onClick={() => setCurrentPage(pg)}
              className={`w-10 h-10 rounded-sm flex items-center justify-center text-base font-normal transition-colors cursor-pointer ${currentPage === pg
                ? "bg-[#E88DA0] text-white font-semibold shadow-2xs"
                : "border border-neutral-300 text-neutral-400 bg-white hover:border-neutral-400"
                }`}
            >
              {pg}
            </button>
          ))}

          {/* Next Page */}
          <button
            onClick={() => setCurrentPage((p) => Math.min(data?.totalPages || 1, p + 1))}
            disabled={currentPage >= (data?.totalPages || 1)}
            className="w-10 h-10 rounded-sm border border-neutral-300 hover:border-neutral-400 bg-white flex items-center justify-center text-neutral-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
            aria-label="Next page"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Centered Professional Delete Confirmation Modal */}
      <DeleteOrderModal
        open={Boolean(orderToDelete)}
        onOpenChange={(open) => {
          if (!open) setOrderToDelete(null)
        }}
        order={orderToDelete}
        onConfirm={handleConfirmDelete}
        isDeleting={deleteOrderMutation.isPending}
      />
    </div>
  )
}

export default OrdersTable
