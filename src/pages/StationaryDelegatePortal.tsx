import { useState } from "react";
import { trpc } from "@/providers/trpc";
import { Loader2, ShoppingCart, CheckCircle2, XCircle, Clock, Building2, Eye, Search } from "lucide-react";
import { OrderDetailsModal } from "@/components/OrderDetailsModal";

const STATUS_META: Record<string, { label: string; cls: string }> = {
  pending: { label: "Pending", cls: "bg-amber-50 text-amber-700" },
  approved: { label: "Approved", cls: "bg-blue-50 text-blue-700" },
  dispatched: { label: "Dispatched", cls: "bg-indigo-50 text-indigo-700" },
  received: { label: "Received", cls: "bg-green-50 text-green-700" },
  fulfilled: { label: "Fulfilled", cls: "bg-green-50 text-green-700" },
  cancelled: { label: "Cancelled", cls: "bg-red-50 text-red-700" },
};

export default function StationaryDelegatePortal() {
  const utils = trpc.useUtils();
  const status = trpc.stationary.getPortalStatus.useQuery();
  const branches = trpc.stationary.myDelegateBranches.useQuery();
  const myOrders = trpc.stationary.myDelegateOrders.useQuery();

  const [selectedBranchId, setSelectedBranchId] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [itemSearch, setItemSearch] = useState("");
  const [orderDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [error, setError] = useState<string | null>(null);
  const [placed, setPlaced] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [viewOrderId, setViewOrderId] = useState<string | null>(null);
  const [view, setView] = useState<"ordering" | "orders">("ordering");

  const selectedBranch = (branches.data ?? []).find((b: any) => b.id === selectedBranchId) ?? null;

  const { data: items, isLoading: itemsLoading, error: itemsError } = trpc.stationary.getDelegateOrderableItems.useQuery(
    { branchId: selectedBranchId },
    { enabled: !!selectedBranchId && !!status.data?.enabled && !!status.data?.inWindow }
  );

  const placeOrder = trpc.stationary.placeDelegateOrder.useMutation({
    onSuccess: (res) => {
      setCart({});
      setShowConfirm(false);
      setPlaced(true);
      utils.stationary.myDelegateOrders.invalidate();
      utils.stationary.getDelegateOrderableItems.invalidate();
      const email = (res as any)?.emailStatus;
      if (email && email.failed > 0) {
        alert(`Order placed, but ${email.failed} notification email(s) could not be sent. ${email.errors?.[0] || "Check email notification settings / sender configuration."}`);
      }
    },
    onError: (e) => {
      setError(e.message);
      setShowConfirm(false);
    },
  });

  const updateItem = trpc.stationary.updateMyOrderItemQty.useMutation({ onSuccess: () => { utils.stationary.myDelegateOrders.invalidate(); } });
  const deleteItem = trpc.stationary.deleteMyOrderItem.useMutation({ onSuccess: () => { utils.stationary.myDelegateOrders.invalidate(); utils.stationary.getDelegateOrderableItems.invalidate(); } });
  const cancelOrder = trpc.stationary.cancelOrder.useMutation({ onSuccess: () => { utils.stationary.myDelegateOrders.invalidate(); utils.stationary.getDelegateOrderableItems.invalidate(); setViewOrderId(null); } });
  const addItem = trpc.stationary.addMyOrderItem.useMutation({ onSuccess: () => { utils.stationary.myDelegateOrders.invalidate(); utils.stationary.getDelegateOrderableItems.invalidate(); } });

  const s = status.data;
  const myOrdersList: any[] = myOrders.data ?? [];
  const viewOrder = myOrdersList.find((o: any) => o.id === viewOrderId) ?? null;
  const modalItems = trpc.stationary.getDelegateOrderableItems.useQuery(
    { branchId: (viewOrder?.branchId as string) || "" },
    { enabled: !!viewOrder?.branchId && viewOrder?.status === "pending" }
  );

  const cartItems = Object.entries(cart).filter(([, q]) => q > 0);
  const cartCount = cartItems.reduce((a, [, q]) => a + q, 0);

  const visibleItems = (items ?? []).filter((item: any) => !itemSearch || item.name.toLowerCase().includes(itemSearch.toLowerCase()));

  const updateQty = (itemId: string, qty: number, threshold: number) => {
    if (qty < 0) return;
    const max = threshold > 0 ? threshold : 9999;
    if (qty > max) return;
    setCart((prev) => ({ ...prev, [itemId]: qty }));
    setError(null);
  };

  const getMax = (item: any) => (item.threshold > 0 ? item.remaining : 9999);

  const confirmOrder = () => {
    if (!selectedBranchId) return;
    placeOrder.mutate({
      branchId: selectedBranchId,
      items: cartItems.map(([itemId, quantity]) => ({ itemId, quantity })),
      orderDate,
    });
  };

  if (status.isLoading) {
    return <div className="p-8 text-center text-gray-400">Loading…</div>;
  }

  const windowLabel = (iso: string | null | undefined) => {
    if (!iso) return null;
    try { return new Date(iso).toLocaleString(); } catch { return iso; }
  };

  const closedMsg = !s?.enabled
    ? "Stationary ordering is currently disabled by the administrator."
    : s?.windowOpenAt && s?.windowCloseAt
      ? `Ordering window: ${windowLabel(s.windowOpenAt)} – ${windowLabel(s.windowCloseAt)}.`
      : s?.windowOpenAt
        ? `Ordering opens at ${windowLabel(s.windowOpenAt)}.`
        : s?.windowCloseAt
          ? `Ordering closed at ${windowLabel(s.windowCloseAt)}.`
          : "Ordering window is not open right now.";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">All Branch Stationary</h1>
        <p className="text-sm text-gray-500 mt-1">Place stationary orders on behalf of assigned branches.</p>
        <div className="mt-3 inline-flex rounded-lg border border-gray-200 bg-white p-1">
          <button onClick={() => setView("ordering")} className={`px-3 py-1.5 text-sm rounded-md transition-colors ${view === "ordering" ? "bg-red-600 text-white" : "text-gray-600 hover:bg-gray-50"}`}>Place an order</button>
          <button onClick={() => setView("orders")} className={`px-3 py-1.5 text-sm rounded-md transition-colors ${view === "orders" ? "bg-red-600 text-white" : "text-gray-600 hover:bg-gray-50"}`}>My placed orders ({myOrdersList.length})</button>
        </div>
      </div>

      {view === "orders" && (
        <div className="bg-white rounded-xl border border-gray-200">
          <div className="p-4 border-b border-gray-200">
            <h3 className="font-semibold text-gray-800">Orders placed by you</h3>
            <p className="text-xs text-gray-500 mt-1">These orders were placed on behalf of branches and are visible to those branches.</p>
          </div>
          {myOrdersList.length === 0 ? (
            <div className="p-8 text-center text-gray-400 text-sm">No orders placed yet.</div>
          ) : (
            <div className="divide-y divide-gray-100">
              {myOrdersList.map((o: any) => {
                const meta = STATUS_META[o.status] || { label: o.status, cls: "bg-gray-100 text-gray-600" };
                return (
                  <div key={o.id} className="p-4 flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-medium text-gray-800">{o.branchName} {o.branchCode ? <span className="text-gray-400">({o.branchCode})</span> : null}</p>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${meta.cls}`}>{meta.label}</span>
                      </div>
                      <p className="text-xs text-gray-400 mt-0.5">Order date: {o.orderDate ? new Date(o.orderDate).toLocaleDateString() : new Date(o.createdAt).toLocaleDateString()} · Placed {new Date(o.createdAt).toLocaleString()}</p>
                      <p className="text-xs text-gray-500 mt-1">{(o.items || []).map((i: any) => `${i.name} x ${i.quantity}`).join(", ") || "No items"}</p>
                    </div>
                    <button onClick={() => setViewOrderId(o.id)} className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-600 border border-red-200 rounded-lg hover:bg-red-50 shrink-0">
                      <Eye className="w-3.5 h-3.5" /> View
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {view === "ordering" && (
        <>
          {placed && (
            <div className="flex items-center gap-2 bg-green-50 border border-green-200 text-green-700 rounded-lg px-4 py-3 text-sm">
              <CheckCircle2 className="w-5 h-5" /> Order placed successfully.
            </div>
          )}
          {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">{error}</div>}

          {!s?.enabled || !s?.inWindow ? (
            <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
              {!s?.enabled ? <XCircle className="w-10 h-10 text-gray-300 mx-auto" /> : <Clock className="w-10 h-10 text-gray-300 mx-auto" />}
              <h2 className="mt-3 text-lg font-semibold text-gray-700">{!s?.enabled ? "Stationary portal is disabled" : "Ordering window is closed"}</h2>
              <p className="text-sm text-gray-500 mt-1">{closedMsg}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200">
                <div className="p-4 border-b border-gray-200 space-y-3">
                  <div>
                    <h3 className="font-semibold text-gray-800 flex items-center gap-2"><Building2 className="w-4 h-4" /> Select branch</h3>
                    <p className="text-xs text-gray-500 mt-1">Choose which branch you are placing this order for.</p>
                  </div>
                  {branches.isLoading ? (
                    <p className="text-sm text-gray-500">Loading assigned branches…</p>
                  ) : (branches.data ?? []).length === 0 ? (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-800">
                      No branches have been assigned to you for all-branch stationary ordering. Ask an administrator to assign branches in Users & Access.
                    </div>
                  ) : (
                    <select
                      value={selectedBranchId}
                      onChange={(e) => { setSelectedBranchId(e.target.value); setCart({}); setError(null); setPlaced(false); }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:border-red-500 focus:ring-1 focus:ring-red-500/20 outline-none"
                    >
                      <option value="">Select a branch…</option>
                      {(branches.data ?? []).map((b: any) => (
                        <option key={b.id} value={b.id}>{b.branchName}{b.branchCode ? ` (${b.branchCode})` : ""}</option>
                      ))}
                    </select>
                  )}
                  {selectedBranch && (
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm text-gray-700">Ordering for: <span className="font-medium">{selectedBranch.branchName}</span></p>
                      <div className="relative w-56">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input type="text" value={itemSearch} onChange={(e) => setItemSearch(e.target.value)} placeholder="Search items..." className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:border-red-500 focus:ring-1 focus:ring-red-500/20 outline-none" />
                      </div>
                    </div>
                  )}
                </div>

                {!selectedBranchId ? (
                  <div className="p-8 text-center text-gray-400 text-sm">Select a branch to view available items.</div>
                ) : itemsLoading ? (
                  <div className="p-8 text-center"><Loader2 className="w-6 h-6 animate-spin text-red-600 mx-auto" /></div>
                ) : itemsError ? (
                  <div className="p-8 text-center text-red-600 text-sm">{itemsError.message}</div>
                ) : (items ?? []).length === 0 ? (
                  <div className="p-8 text-center text-gray-400 text-sm">No stationary items are available yet.</div>
                ) : visibleItems.length === 0 ? (
                  <div className="p-8 text-center text-gray-400 text-sm">No items match your search.</div>
                ) : (
                  <div className="divide-y divide-gray-100">
                    {visibleItems.map((item: any) => {
                      const max = getMax(item);
                      const qty = cart[item.id] ?? 0;
                      const exhausted = item.threshold > 0 && item.remaining <= 0;
                      return (
                        <div key={item.id} className="p-4 flex items-center gap-4">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-800">{item.name}</p>
                            <p className="text-xs text-gray-500">{item.unit || "—"}{item.description ? ` · ${item.description}` : ""}</p>
                          </div>
                          <div className="text-xs text-gray-500 w-28 text-right">
                            {item.threshold > 0 ? (
                              exhausted ? <span className="text-red-600 font-medium">Limit reached</span> : <span>Remaining: <span className="font-medium text-gray-700">{item.remaining}</span> / {item.threshold}</span>
                            ) : <span className="text-gray-400">No limit</span>}
                          </div>
                          <div className="flex items-center gap-2">
                            <button type="button" disabled={qty <= 0} onClick={() => updateQty(item.id, qty - 1, item.threshold)} className="w-8 h-8 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-40">-</button>
                            <input type="number" min={0} max={max} value={qty} disabled={exhausted} onChange={(e) => updateQty(item.id, Number(e.target.value), item.threshold)} className="w-16 text-center border border-gray-300 rounded-lg py-1.5 text-sm disabled:bg-gray-50" />
                            <button type="button" disabled={exhausted || qty >= max} onClick={() => updateQty(item.id, qty + 1, item.threshold)} className="w-8 h-8 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-40">+</button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="bg-white rounded-xl border border-gray-200 p-4 h-fit sticky top-4">
                <h3 className="font-semibold text-gray-800 flex items-center gap-2"><ShoppingCart className="w-4 h-4" /> Order summary</h3>
                <div className="mt-3 text-sm text-gray-600 space-y-1">
                  <p><span className="text-gray-500">Branch:</span> <span className="font-medium text-gray-800">{selectedBranch?.branchName || "Not selected"}</span></p>
                  <p><span className="text-gray-500">Order date:</span> <span className="font-medium text-gray-800">{new Date(orderDate).toLocaleDateString()}</span></p>
                </div>
                <div className="mt-4 border-t border-gray-100 pt-3 space-y-2">
                  {cartItems.length === 0 ? (
                    <p className="text-sm text-gray-400">No items selected.</p>
                  ) : cartItems.map(([itemId, qty]) => {
                    const item = (items ?? []).find((i: any) => i.id === itemId);
                    if (!item) return null;
                    return <div key={itemId} className="flex justify-between text-sm"><span className="text-gray-700">{(item as any).name}</span><span className="text-gray-500">x {qty}</span></div>;
                  })}
                </div>
                <button
                  onClick={() => { setError(null); setPlaced(false); setShowConfirm(true); }}
                  disabled={!selectedBranchId || cartItems.length === 0 || placeOrder.isPending}
                  className="mt-4 w-full px-4 py-2.5 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 disabled:opacity-50"
                >
                  {placeOrder.isPending ? "Placing..." : `Place order (${cartCount} item${cartCount === 1 ? "" : "s"})`}
                </button>
                <p className="text-[11px] text-gray-400 mt-2">The order will be created for the selected branch and will be visible in that branch's orders.</p>
              </div>
            </div>
          )}
        </>
      )}

      {showConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full">
            <div className="p-5 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-800">Confirm order</h3>
              <p className="text-sm text-gray-500 mt-1">Place this stationary order for <span className="font-medium text-gray-700">{selectedBranch?.branchName}</span>?</p>
            </div>
            <div className="p-5 space-y-2 max-h-64 overflow-y-auto">
              {cartItems.map(([itemId, qty]) => {
                const item = (items ?? []).find((i: any) => i.id === itemId);
                if (!item) return null;
                return <div key={itemId} className="flex justify-between text-sm"><span className="text-gray-700">{(item as any).name}</span><span className="text-gray-500">x {qty}</span></div>;
              })}
            </div>
            <div className="p-5 border-t border-gray-200 flex gap-3 justify-end">
              <button onClick={() => setShowConfirm(false)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
              <button onClick={confirmOrder} disabled={placeOrder.isPending} className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 disabled:opacity-50">
                {placeOrder.isPending ? "Placing..." : "Confirm & place order"}
              </button>
            </div>
          </div>
        </div>
      )}

      {viewOrder && (
        <OrderDetailsModal
          order={viewOrder}
          onClose={() => setViewOrderId(null)}
          mode="branch"
          canEdit={viewOrder.status === "pending"}
          onUpdateQty={(orderItemId, quantity) => updateItem.mutate({ orderItemId, quantity })}
          onDeleteItem={(orderItemId) => deleteItem.mutate({ orderItemId })}
          onCancelOrder={() => { if (confirm("Cancel this order?")) cancelOrder.mutate({ orderId: viewOrder.id }); }}
          cancelPending={cancelOrder.isPending}
          onAddItem={(itemId, quantity) => addItem.mutate({ orderId: viewOrder.id, itemId, quantity })}
          availableItems={(modalItems.data ?? []) as any}
          itemsLoading={modalItems.isLoading || modalItems.isFetching}
          addPending={addItem.isPending}
        />
      )}
    </div>
  );
}
