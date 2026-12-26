/** "Report this listing" control (AQR-55). Place it on the property details page. */
import { Flag } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

import { errorMessage } from "../../services/api";
import { REPORT_REASONS, submitReport } from "../../services/reports.service";
import Button from "../common/Button";

export default function ReportButton({ propertyId }: { propertyId: number }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState("");

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        try {
            await submitReport(propertyId, { reason: String(form.get("reason")), details: String(form.get("details")).trim() });
            setSent(true);
            dialog.current?.close();
        } catch (e) {
            setError(errorMessage(e));
        }
    }

    return (
        <>
            <Button onClick={() => dialog.current?.showModal()} disabled={sent}>
                <Flag size={14} aria-hidden="true" />
                {sent ? "Report sent" : "Report listing"}
            </Button>
            <dialog ref={dialog} className="m-auto w-[min(92vw,26rem)] rounded border border-line bg-ivory p-5 backdrop:bg-black/40">
                <form onSubmit={submit} className="space-y-3">
                    <h2 className="font-serif text-xl font-bold">Report this listing</h2>
                    <label className="block text-sm font-medium">
                        Reason
                        <select name="reason" required className="field mt-1">
                            {REPORT_REASONS.map((reason) => <option key={reason}>{reason}</option>)}
                        </select>
                    </label>
                    <label className="block text-sm font-medium">
                        Details (optional)
                        <textarea name="details" rows={3} maxLength={1000} className="field mt-1" />
                    </label>
                    {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
                    <div className="flex justify-end gap-2">
                        <Button onClick={() => dialog.current?.close()}>Cancel</Button>
                        <Button type="submit" variant="primary">Send report</Button>
                    </div>
                </form>
            </dialog>
        </>
    );
}
