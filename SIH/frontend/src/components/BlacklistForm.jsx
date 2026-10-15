import { useState } from "react";
import { ShieldAlert } from "lucide-react";

export function BlacklistForm({ onSubmit, initialValues = {}, isSaving = false }) {
  const [form, setForm] = useState({
    vehicleNumber: "",
    ownerName: "",
    vehicleType: "Car",
    reason: "",
    severity: "warning",
    notes: "",
    ...initialValues,
  });

  const handleChange = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const vehicleNumber = form.vehicleNumber.trim();
    if (!vehicleNumber) return;

    const saved = await onSubmit?.({
      ...form,
      vehicleNumber,
      severity: form.severity || "warning",
    });
    if (saved === false) return;

    setForm({
      vehicleNumber: "",
      ownerName: "",
      vehicleType: "Car",
      reason: "",
      severity: "warning",
      notes: "",
    });
  };

  return (
    <form onSubmit={handleSubmit} className="glass-panel overflow-hidden">
      <div className="panel-head">
        <h2 className="data-label">Blacklist entry</h2>
      </div>
      <div className="space-y-3 p-4">
        <div>
          <label htmlFor="vehicle-number" className="text-xs font-medium text-muted-foreground">
            Vehicle Number <span className="text-destructive">*</span>
          </label>
          <input
            id="vehicle-number"
            value={form.vehicleNumber}
            onChange={handleChange("vehicleNumber")}
            placeholder="MH12AB1234"
            className="mt-1 h-10 w-full rounded-md border border-input bg-secondary/60 px-3 text-sm uppercase outline-none placeholder:text-muted-foreground focus:border-ring"
            required
          />
        </div>

        <div>
          <label htmlFor="owner-name" className="text-xs font-medium text-muted-foreground">
            Owner Name
          </label>
          <input
            id="owner-name"
            value={form.ownerName}
            onChange={handleChange("ownerName")}
            placeholder="Optional"
            className="mt-1 h-10 w-full rounded-md border border-input bg-secondary/60 px-3 text-sm outline-none placeholder:text-muted-foreground focus:border-ring"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="vehicle-type" className="text-xs font-medium text-muted-foreground">
              Vehicle Type
            </label>
            <select
              id="vehicle-type"
              value={form.vehicleType}
              onChange={handleChange("vehicleType")}
              className="mt-1 h-10 w-full rounded-md border border-input bg-secondary/60 px-3 text-sm outline-none focus:border-ring"
            >
              <option>Car</option>
              <option>Bike</option>
              <option>Truck</option>
              <option>Bus</option>
            </select>
          </div>

          <div>
            <label htmlFor="severity" className="text-xs font-medium text-muted-foreground">
              Severity
            </label>
            <select
              id="severity"
              value={form.severity}
              onChange={handleChange("severity")}
              className="mt-1 h-10 w-full rounded-md border border-input bg-secondary/60 px-3 text-sm outline-none focus:border-ring"
            >
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="normal">Normal</option>
            </select>
            <p className="mt-1 text-[11px] text-muted-foreground/70">
              A warning appears when ANPR detects this plate.
            </p>
          </div>
        </div>

        <div>
          <label htmlFor="reason" className="text-xs font-medium text-muted-foreground">
            Reason
          </label>
          <textarea
            id="reason"
            value={form.reason}
            onChange={handleChange("reason")}
            rows={3}
            className="mt-1 w-full rounded-md border border-input bg-secondary/60 px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus:border-ring"
            placeholder="Example: Repeat evasion, stolen plate, suspicious route"
          />
        </div>

        <div>
          <label htmlFor="notes" className="text-xs font-medium text-muted-foreground">
            Notes
          </label>
          <textarea
            id="notes"
            value={form.notes}
            onChange={handleChange("notes")}
            rows={3}
            className="mt-1 w-full rounded-md border border-input bg-secondary/60 px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus:border-ring"
            placeholder="Additional investigation notes"
          />
        </div>

        <div className="flex flex-wrap gap-2 pt-2">
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <ShieldAlert className="size-4" aria-hidden="true" />
            {isSaving ? "Saving..." : "Add Vehicle"}
          </button>
          <button
            type="button"
            onClick={() => setForm({
              vehicleNumber: "",
              ownerName: "",
              vehicleType: "Car",
              reason: "",
              severity: "warning",
              notes: "",
            })}
            className="rounded-md border border-input bg-secondary px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary/80"
          >
            Clear Form
          </button>
        </div>
      </div>
    </form>
  );
}

export default BlacklistForm;
