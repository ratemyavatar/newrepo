import { Button } from "@components/Button";
import { Card } from "@components/Card";
import { Heading } from "@components/Heading";
import { Margins } from "@components/margins";
import { Paragraph } from "@components/Paragraph";
import { copyToClipboard } from "@utils/clipboard";
import { RenderModalProps } from "@vencord/discord-types";
import { Modal, openModal, RestAPI, showToast, TextInput, useEffect, useState } from "@webpack/common";

type Store = { enabled: boolean; address: string; amount_sol: string | null; amount_usd: string | null; sol_usd: string | null; currency: string };
type Order = { id: string; description: string; icon: string; amount_sol: string; amount_usd?: string | null; status: "pending" | "approved" | "rejected"; created_at: string };

const MAX_ICON_BYTES = 1024 * 1024;
const STATUS_LABEL: Record<Order["status"], string> = { pending: "Waiting for review", approved: "Approved", rejected: "Not approved" };
const STATUS_COLOR: Record<Order["status"], string> = {
    pending: "var(--text-warning, #f0b232)",
    approved: "var(--text-positive, #23a55a)",
    rejected: "var(--text-danger, #f23f43)",
};

const readImage = (file: File) =>
    new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error ?? new Error("Couldn't read the image"));
        reader.readAsDataURL(file);
    });

const errorText = (error: unknown) => {
    const body = (error as { body?: { message?: string } })?.body;
    return body?.message ?? (error instanceof Error ? error.message : "Something went wrong, try again.");
};

function CopyRow({ label, value }: { label: string; value: string }) {
    return (
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
                <Heading tag="h5" className={Margins.bottom8}>
                    {label}
                </Heading>
                <code
                    style={{
                        display: "block",
                        padding: "8px 10px",
                        borderRadius: 8,
                        background: "var(--background-secondary, #2b2d31)",
                        color: "var(--text-default, #dbdee1)",
                        wordBreak: "break-all",
                        userSelect: "all",
                    }}
                >
                    {value}
                </code>
            </div>
            <Button
                size="small"
                variant="secondary"
                style={{ alignSelf: "flex-end" }}
                onClick={() => copyToClipboard(value).then(() => showToast({ text: `Copied ${label.toLowerCase()}`, variant: "success" } as never))}
            >
                Copy
            </Button>
        </div>
    );
}

function BadgeStoreModal(props: RenderModalProps) {
    const [store, setStore] = useState<Store | null>(null);
    const [orders, setOrders] = useState<Order[]>([]);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [description, setDescription] = useState("");
    const [signature, setSignature] = useState("");
    const [icon, setIcon] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [sent, setSent] = useState(false);

    const load = () =>
        RestAPI.get({ url: "/users/@me/badge-orders" })
            .then((res: { body: { store: Store; orders: Order[] } }) => {
                setLoadError(null);
                setStore(res.body.store);
                setOrders(res.body.orders);
            })
            .catch((err: unknown) => setLoadError(errorText(err)));

    useEffect(() => {
        load();
    }, []);

    const pickIcon = async (file?: File | null) => {
        setError(null);
        if (!file) return;
        if (!file.type.startsWith("image/")) return setError("Pick a PNG, JPG, GIF or WebP image.");
        if (file.size > MAX_ICON_BYTES) return setError("The image has to be under 1 MB.");
        setIcon(await readImage(file));
    };

    const submit = async () => {
        setError(null);
        setSubmitting(true);
        try {
            await RestAPI.post({ url: "/users/@me/badge-orders", body: { description, icon_data: icon, tx_signature: signature.trim() || null, amount_sol: store?.amount_sol } });
            setSent(true);
            setDescription("");
            setSignature("");
            setIcon(null);
            await load();
        } catch (err) {
            setError(errorText(err));
            if ((err as { status?: number })?.status === 409) await load();
        } finally {
            setSubmitting(false);
        }
    };

    const ready = !!store?.enabled && !!description.trim() && !!icon && !submitting;

    return (
        <Modal
            {...props}
            size="md"
            title="Buy a Custom Badge"
            actions={
                sent || !store?.enabled
                    ? [{ text: "Close", variant: "primary", onClick: props.onClose }]
                    : [
                          { text: "Cancel", variant: "secondary", onClick: props.onClose },
                          { text: submitting ? "Sending…" : "I've Sent It", variant: "primary", onClick: submit, disabled: !ready },
                      ]
            }
        >
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {loadError && <Paragraph style={{ color: "var(--text-danger, #f23f43)" }}>{loadError}</Paragraph>}
                {!store && !loadError && <Paragraph>Loading…</Paragraph>}
                {store && !store.enabled && (
                    <Paragraph>
                        {store.amount_usd && !store.amount_sol ? "The SOL price couldn't be fetched right now. Try again in a minute." : "Custom badges aren't for sale right now."}
                    </Paragraph>
                )}
                {store?.enabled && sent && (
                    <Card variant="success" defaultPadding className={Margins.bottom16}>
                        Thanks! Your order is in. Staff will check the payment and approve it, and you'll get a message from the official account when it's on your profile.
                    </Card>
                )}
                {store?.enabled && !sent && (
                    <>
                        <Paragraph className={Margins.bottom16}>
                            {store.amount_usd && (
                                <>
                                    A custom badge costs <strong>${store.amount_usd}</strong>.{" "}
                                </>
                            )}
                            Send exactly <strong>{store.amount_sol} SOL</strong>
                            {store.sol_usd ? ` (1 SOL ≈ $${store.sol_usd})` : ""} to the address below, then fill in your badge and press I've Sent It. Staff approve the badge once
                            the payment arrives.
                        </Paragraph>
                        <CopyRow label="Amount (SOL)" value={store.amount_sol ?? ""} />
                        <CopyRow label="Solana address" value={store.address} />
                        <Heading tag="h5" className={Margins.bottom8}>
                            Badge text
                        </Heading>
                        <TextInput placeholder="Shown when someone hovers your badge" value={description} maxLength={64} onChange={setDescription} />
                        <Heading tag="h5" className={Margins.top16}>
                            Badge image
                        </Heading>
                        <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "8px 0" }}>
                            <div
                                style={{
                                    width: 48,
                                    height: 48,
                                    borderRadius: 8,
                                    background: "var(--background-secondary, #2b2d31)",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                }}
                            >
                                {icon ? <img src={icon} alt="" style={{ width: 32, height: 32, objectFit: "contain" }} /> : null}
                            </div>
                            <label style={{ cursor: "pointer" }}>
                                <span style={{ color: "var(--text-link, #00a8fc)" }}>{icon ? "Change image" : "Choose an image"}</span>
                                <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/gif,image/webp"
                                    style={{ display: "none" }}
                                    onChange={(event) => pickIcon(event.currentTarget.files?.[0])}
                                />
                            </label>
                        </div>
                        <Paragraph className={Margins.bottom16}>A square image works best. It shows at 22px on profiles. Max 1 MB.</Paragraph>
                        <Heading tag="h5" className={Margins.bottom8}>
                            Transaction signature (optional)
                        </Heading>
                        <TextInput placeholder="Helps staff find your payment faster" value={signature} onChange={setSignature} />
                        {error && <Paragraph style={{ color: "var(--text-danger, #f23f43)", marginTop: 8 }}>{error}</Paragraph>}
                    </>
                )}
                {orders.length > 0 && (
                    <div className={Margins.top16}>
                        <Heading tag="h5" className={Margins.bottom8}>
                            Your orders
                        </Heading>
                        {orders.map((order) => (
                            <div key={order.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 0" }}>
                                <img src={`/badge-icons/${order.icon}.png`} alt="" style={{ width: 22, height: 22, objectFit: "contain" }} />
                                <span style={{ flex: 1, color: "var(--text-default, #dbdee1)" }}>{order.description}</span>
                                <span style={{ color: STATUS_COLOR[order.status], fontSize: 12 }}>{STATUS_LABEL[order.status]}</span>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </Modal>
    );
}

export const openBadgeStore = () => openModal((props: RenderModalProps) => <BadgeStoreModal {...props} />);
