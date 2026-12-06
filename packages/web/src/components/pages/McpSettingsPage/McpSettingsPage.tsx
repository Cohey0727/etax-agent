import { useState } from "react";
import { Col } from "@components/atoms";
import { ApiKeysPanel, McpConnectionPanel } from "@components/organisms/settings";
import { CreatedApiKey } from "@types";

/**
 * MCP設定ページ。外部エージェント（MCPクライアント）との接続に必要な
 * APIキーの管理と接続情報をまとめた画面。キーの発行・失効は権限昇格に
 * あたるため、MCPツール化せずこの画面（人間の操作）だけが正規経路。
 * 発行直後の平文キーはページで保持し、接続パネルの設定テキストへ差し込む。
 */
export const McpSettingsPage = () => {
  const [createdKey, setCreatedKey] = useState<CreatedApiKey | null>(null);
  return (
    <Col gap="lg">
      <ApiKeysPanel onCreatedKeyChange={setCreatedKey} />
      <McpConnectionPanel apiKey={createdKey?.key ?? null} />
    </Col>
  );
};
