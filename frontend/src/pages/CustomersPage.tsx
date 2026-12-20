import { useId, useState } from "react";
import type { FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "../components/AppShell";
import { archiveCustomer, createCustomer, fetchCustomers, restoreCustomer, updateCustomer } from "../api/customers";
import { isApiError } from "../api/errors";
import { emptyListMessage } from "../components/emptyListMessage";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useConfirmation } from "../components/useConfirmation";
import { useDebouncedValue } from "../components/useDebouncedValue";
import { Pagination } from "../components/Pagination";
import type { Customer } from "../api/types";
import type { CustomerStatusFilter } from "../api/customers";

const PAGE_SIZE = 25;

const STATUS_TABS: { value: CustomerStatusFilter; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "archived", label: "Archived" },
  { value: "all", label: "All" },
];

export function CustomersPage() {
  // One stable prefix per mounted page, so every label points at its
  // own control even where two forms reuse a field name.
  const fieldId = useId();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  // Controlled by `search` for instant typing, keyed on the settled value
  // so a typed word costs one request rather than one per keystroke.
  const debouncedSearch = useDebouncedValue(search);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<CustomerStatusFilter>("active");
  // null = form closed; a Customer = editing it; "new" = the create form.
  const [formTarget, setFormTarget] = useState<Customer | "new" | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);

  const editing = formTarget !== null && formTarget !== "new" ? formTarget : null;

  const customersQuery = useQuery({
    queryKey: ["customers", debouncedSearch, status, page],
    queryFn: () => fetchCustomers({ page, pageSize: PAGE_SIZE, status, ...(debouncedSearch ? { search: debouncedSearch } : {}) }),
    placeholderData: (previous) => previous,
  });

  function onSaved() {
    queryClient.invalidateQueries({ queryKey: ["customers"] });
    setFormTarget(null);
  }

  const createMutation = useMutation({
    mutationFn: createCustomer,
    onSuccess: onSaved,
    onError: (err) => {
      setFormError(isApiError(err) ? err.response?.data?.error ?? "Could not create customer" : "Could not create customer");
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, ...payload }: { id: string } & Parameters<typeof updateCustomer>[1]) =>
      updateCustomer(id, payload),
    onSuccess: onSaved,
    onError: (err) => {
      setFormError(isApiError(err) ? err.response?.data?.error ?? "Could not update customer" : "Could not update customer");
    },
  });

  const saving = createMutation.isPending || updateMutation.isPending;

  const pendingArchive = useConfirmation<Customer>();

  const archiveMutation = useMutation({
    mutationFn: archiveCustomer,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["customers"] }),
    onError: (err) => {
      setRowError(isApiError(err) ? err.response?.data?.error ?? "Could not archive customer" : "Could not archive customer");
    },
  });

  const restoreMutation = useMutation({
    mutationFn: restoreCustomer,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["customers"] }),
    onError: (err) => {
      setRowError(isApiError(err) ? err.response?.data?.error ?? "Could not restore customer" : "Could not restore customer");
    },
  });

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const form = new FormData(e.currentTarget);
    const payload = {
      name: String(form.get("name")),
      email: String(form.get("email") || "") || undefined,
      phone: String(form.get("phone") || "") || undefined,
    };

    if (editing) {
      updateMutation.mutate({ id: editing.id, ...payload });
    } else {
      createMutation.mutate(payload);
    }
  }

  return (
    <AppShell>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold text-gray-900">Customers</h1>
        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setFormTarget((current) => (current === null ? "new" : null));
          }}
          className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          {formTarget !== null ? "Cancel" : "Add customer"}
        </button>
      </div>

      {formTarget !== null && (
        <form
          // Remounts the form when switching between create and editing a
          // different customer, so the uncontrolled inputs pick up new defaults.
          key={editing?.id ?? "new"}
          onSubmit={handleSubmit}
          className="mb-6 grid grid-cols-2 gap-4 rounded-lg border border-gray-200 bg-white p-4"
        >
          <div className="col-span-2 text-sm font-medium text-gray-900">
            {editing ? `Edit ${editing.name}` : "New customer"}
          </div>
          {formError && <div role="alert" className="col-span-2 text-sm text-red-600">{formError}</div>}
          <div>
            <label htmlFor={`${fieldId}-name`} className="block text-sm font-medium text-gray-700">Name</label>
            <input
              id={`${fieldId}-name`}
              name="name"
              required
              defaultValue={editing?.name}
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor={`${fieldId}-email`} className="block text-sm font-medium text-gray-700">Email</label>
            <input
              id={`${fieldId}-email`}
              name="email"
              type="email"
              defaultValue={editing?.email ?? ""}
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor={`${fieldId}-phone`} className="block text-sm font-medium text-gray-700">Phone</label>
            <input
              id={`${fieldId}-phone`}
              name="phone"
              defaultValue={editing?.phone ?? ""}
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saving ? "Saving..." : editing ? "Save changes" : "Save customer"}
            </button>
          </div>
        </form>
      )}

      <div className="mb-4 flex gap-1 rounded-md border border-gray-200 bg-white p-1 w-fit">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => {
              setRowError(null);
              setStatus(tab.value);
              setPage(1);
            }}
            className={`rounded px-3 py-1.5 text-sm font-medium ${
              status === tab.value ? "bg-brand-50 text-brand-700" : "text-gray-600 hover:bg-gray-100"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <input
        placeholder="Search by name or email..."
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setPage(1);
        }}
        className="mb-4 w-full max-w-sm rounded-md border border-gray-300 px-3 py-2 text-sm"
      />

      {rowError && <div role="alert" className="mb-4 text-sm text-red-600">{rowError}</div>}

      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <caption className="sr-only">Customers</caption>
          <thead className="bg-gray-50">
            <tr>
              <th scope="col" className="px-4 py-2 text-left font-medium text-gray-600">Name</th>
              <th scope="col" className="px-4 py-2 text-left font-medium text-gray-600">Email</th>
              <th scope="col" className="px-4 py-2 text-left font-medium text-gray-600">Phone</th>
              <th scope="col" className="px-4 py-2 text-right font-medium text-gray-600">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {customersQuery.isLoading && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-gray-500">Loading...</td>
              </tr>
            )}
            {customersQuery.isError && (
              <tr>
                <td colSpan={4} role="alert" className="px-4 py-6 text-center text-red-600">Failed to load customers.</td>
              </tr>
            )}
            {customersQuery.data?.items.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-gray-500">{emptyListMessage({ noun: "customers", status, search: debouncedSearch })}</td>
              </tr>
            )}
            {customersQuery.data?.items.map((customer) => (
              <tr key={customer.id} className={customer.isActive ? undefined : "bg-gray-50 text-gray-500"}>
                <td className="px-4 py-2">
                  {customer.name}
                  {!customer.isActive && (
                    <span className="ml-2 rounded-full bg-gray-200 px-2 py-0.5 text-xs font-medium text-gray-600">
                      Archived
                    </span>
                  )}
                </td>
                <td className="px-4 py-2 text-gray-500">{customer.email ?? "—"}</td>
                <td className="px-4 py-2 text-gray-500">{customer.phone ?? "—"}</td>
                <td className="px-4 py-2 text-right">
                  {customer.isActive ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setFormError(null);
                          setFormTarget(customer);
                        }}
                        className="text-xs text-brand-600 hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRowError(null);
                          pendingArchive.request(customer);
                        }}
                        className="ml-3 text-xs text-red-600 hover:underline"
                      >
                        Archive
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setRowError(null);
                        restoreMutation.mutate(customer.id);
                      }}
                      className="text-xs text-brand-600 hover:underline"
                    >
                      Restore
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Pagination
        page={customersQuery.data?.page ?? page}
        pageSize={customersQuery.data?.pageSize ?? PAGE_SIZE}
        total={customersQuery.data?.total ?? 0}
        onPageChange={setPage}
        label="customers"
      />

      <ConfirmDialog
        open={pendingArchive.isOpen}
        title="Archive this customer?"
        description={
          <>
            <strong>{pendingArchive.target?.name}</strong> will be hidden from lists and from
            the new-order dropdowns. Their sales orders are kept, and you can restore them
            from the Archived tab at any time.
          </>
        }
        confirmLabel="Archive customer"
        busy={archiveMutation.isPending}
        onCancel={pendingArchive.cancel}
        onConfirm={() => pendingArchive.confirm((customer) => archiveMutation.mutate(customer.id))}
      />
    </AppShell>
  );
}
