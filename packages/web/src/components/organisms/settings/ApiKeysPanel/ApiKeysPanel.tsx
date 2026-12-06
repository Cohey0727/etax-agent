/**
 * ApiKeysPanel.tsx — 外部エージェント連携（MCP）用 API キーの管理パネル。
 *
 * 発行（名前＋有効期限）・一覧（マスク表示＋状態）・失効を扱う。
 * 平文キーは発行時の応答でしか返らないため、発行直後だけ画面に残して
 * コピーさせる。DB にはハッシュだけが保存される。
 * 未ログイン（認証オフのローカル運用含む）では管理できないため案内だけ出す。
 */
import { useEffect, useState } from "react";
import {
  Badge,
  Button,
  Card,
  Col,
  Icon,
  Input,
  Row,
  SkeletonBar,
  Table,
  TableCell,
  TableHeaderCell,
  Text,
} from "@components/atoms";
import { ApiKeyItem, ApiKeyScope, ApiKeyStatus, CreatedApiKey, StatusMessage } from "@types";
import {
  ApiError,
  createApiKey,
  fetchApiKeys,
  formatApiKeyLastUsed,
  formatDateTime,
  maskApiKey,
  revokeApiKey,
} from "@utils";
import { apiKeyScopeLabels, CreateApiKeyModal } from "../CreateApiKeyModal";
import { RevokeApiKeyModal } from "../RevokeApiKeyModal";
import styles from "./ApiKeysPanel.css";

/** anonymous は未ログイン（401）、failed はそれ以外の理由で一覧を読めなかったとき。 */
type LoadState = "loading" | "anonymous" | "failed" | "ready";

/** ステータスの表示ラベル（列挙分岐はマッピング表で持つ）。 */
const apiKeyStatusLabels: Record<ApiKeyStatus, string> = {
  active: "有効",
  revoked: "失効",
  expired: "期限切れ",
};

/** 一覧の読み込み結果。 */
interface KeysView {
  loadState: LoadState;
  keys: ApiKeyItem[];
}

/** 一覧を読み込み、表示状態にして返す。 */
async function loadKeysView(): Promise<KeysView> {
  try {
    return { loadState: "ready", keys: await fetchApiKeys() };
  } catch (e) {
    return {
      loadState: e instanceof ApiError && e.status === 401 ? "anonymous" : "failed",
      keys: [],
    };
  }
}

/** 読み込み中に表の代わりへ出すスケルトンの行数。 */
const skeletonRows: readonly number[] = [1, 2, 3];

export interface ApiKeysPanelProps {
  /** 発行直後の平文キーが変わったときに親へ知らせる（MCP接続パネルの設定テキストへの差し込み用）。 */
  onCreatedKeyChange?: (key: CreatedApiKey | null) => void;
}

export const ApiKeysPanel = ({ onCreatedKeyChange }: ApiKeysPanelProps) => {
  const [{ loadState, keys }, setKeysView] = useState<KeysView>({ loadState: "loading", keys: [] });
  const [createOpen, setCreateOpen] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<ApiKeyItem | null>(null);
  const [createdKey, setCreatedKey] = useState<CreatedApiKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<StatusMessage | null>(null);

  const reload = async () => {
    setKeysView(await loadKeysView());
  };

  useEffect(() => {
    let cancelled = false;
    void loadKeysView().then((view) => {
      if (!cancelled) setKeysView(view);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCreate = async (name: string, expiresAt: string | null, scope: ApiKeyScope) => {
    setBusy(true);
    setMessage(null);
    try {
      const created = await createApiKey(name, expiresAt, scope);
      setCreatedKey(created);
      onCreatedKeyChange?.(created);
      setCreateOpen(false);
      await reload();
      setMessage({ ok: true, text: "APIキーを発行しました。下のキーを控えてください" });
    } catch {
      setMessage({ ok: false, text: "APIキーの発行に失敗しました" });
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setBusy(true);
    setMessage(null);
    try {
      await revokeApiKey(revokeTarget.id);
      if (createdKey?.id === revokeTarget.id) {
        setCreatedKey(null);
        onCreatedKeyChange?.(null);
      }
      setRevokeTarget(null);
      await reload();
      setMessage({ ok: true, text: "APIキーを失効させました" });
    } catch {
      setMessage({ ok: false, text: "APIキーの失効に失敗しました" });
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCreated = async () => {
    if (!createdKey) return;
    try {
      await navigator.clipboard.writeText(createdKey.key);
      setMessage({ ok: true, text: "キーをコピーしました" });
    } catch {
      setMessage({ ok: false, text: "コピーに失敗しました。キーを選択して控えてください" });
    }
  };

  return (
    <Card>
      <Col gap="md">
        <Row gap="sm" align="center">
          <Text variant="sectionTitle">APIキー</Text>
          {loadState === "ready" ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Icon name="plus" size={14} />
              キーを発行
            </Button>
          ) : null}
        </Row>
        <Text variant="caption">
          MCP
          クライアントから接続するためのキーです。キーは発行時に一度だけ表示され、サーバーにはハッシュだけが保存されます。有効期限を過ぎたキーや失効させたキーは使えなくなります。
        </Text>
        {loadState === "loading" ? (
          <Col gap="sm" aria-hidden="true">
            {skeletonRows.map((row) => (
              <SkeletonBar key={row} height={28} />
            ))}
          </Col>
        ) : loadState === "anonymous" ? (
          <Text variant="caption">
            APIキーの発行・管理にはログインが必要です（認証が有効な運用でのみ使えます）。
          </Text>
        ) : loadState === "failed" ? (
          <Text variant="caption">⚠ APIキーの読み込みに失敗しました</Text>
        ) : null}
        {/* 発行した平文キーは二度と取得できないので、一覧の読み直しに失敗しても出し続ける。 */}
        {createdKey ? (
          <Col gap="sm">
            <Text variant="body" className={styles.fieldLabel}>
              発行したキー（この画面を離れると二度と表示されません）
            </Text>
            <div className={styles.fieldWrap}>
              <Input
                value={createdKey.key}
                readOnly
                aria-label="発行したAPIキー"
                className={styles.keyInput}
              />
              <Row
                as="button"
                gap="none"
                align="center"
                justify="center"
                wrap="never"
                type="button"
                className={styles.fieldCopyButton}
                onClick={handleCopyCreated}
                aria-label="発行したAPIキーをコピー"
              >
                <Icon name="copy" size={16} />
              </Row>
            </div>
          </Col>
        ) : null}
        {loadState === "ready" ? (
          <>
            {keys.length === 0 ? (
              <Text variant="caption">
                まだAPIキーはありません。「キーを発行」から最初のキーを作成してください。
              </Text>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <TableHeaderCell>名前</TableHeaderCell>
                    <TableHeaderCell>キー</TableHeaderCell>
                    <TableHeaderCell>操作範囲</TableHeaderCell>
                    <TableHeaderCell>作成日</TableHeaderCell>
                    <TableHeaderCell>最終利用</TableHeaderCell>
                    <TableHeaderCell>有効期限</TableHeaderCell>
                    <TableHeaderCell>ステータス</TableHeaderCell>
                    <TableHeaderCell>操作</TableHeaderCell>
                  </tr>
                </thead>
                <tbody>
                  {keys.map((key) => (
                    <tr key={key.id}>
                      <TableCell>{key.name !== "" ? key.name : "（名前なし）"}</TableCell>
                      <TableCell>
                        <Badge>{maskApiKey(key.key_prefix)}</Badge>
                      </TableCell>
                      <TableCell>
                        {key.scope ? apiKeyScopeLabels[key.scope] : "未指定（使えません）"}
                      </TableCell>
                      <TableCell>{formatDateTime(key.created_at)}</TableCell>
                      <TableCell>{formatApiKeyLastUsed(key.last_used_at)}</TableCell>
                      <TableCell>
                        {key.expires_at ? formatDateTime(key.expires_at) : "無期限"}
                      </TableCell>
                      <TableCell>
                        <Badge>{apiKeyStatusLabels[key.status]}</Badge>
                      </TableCell>
                      <TableCell>
                        {key.status === "active" ? (
                          <Button
                            appearance="outline"
                            tone="neutral"
                            size="sm"
                            onClick={() => setRevokeTarget(key)}
                            disabled={busy}
                            disabledReason="処理中です"
                            aria-label={`「${key.name}」を失効させる`}
                          >
                            <Icon name="trash" size={14} />
                            失効
                          </Button>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </>
        ) : null}
        {message ? (
          <Text variant="caption">
            {message.ok ? "✓ " : "⚠ "}
            {message.text}
          </Text>
        ) : null}
      </Col>
      {createOpen ? (
        <CreateApiKeyModal
          busy={busy}
          onClose={() => setCreateOpen(false)}
          onSubmit={(name, expiresAt, scope) => void handleCreate(name, expiresAt, scope)}
        />
      ) : null}
      {revokeTarget ? (
        <RevokeApiKeyModal
          target={revokeTarget}
          busy={busy}
          onClose={() => setRevokeTarget(null)}
          onConfirm={() => void handleRevoke()}
        />
      ) : null}
    </Card>
  );
};
