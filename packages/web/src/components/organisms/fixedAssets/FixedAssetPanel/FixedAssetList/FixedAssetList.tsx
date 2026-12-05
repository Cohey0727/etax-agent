import { clsx } from "clsx";
import {
  depreciationMethodLabels,
  disposedYearOf,
  fixedAssetIncomeTypeLabel,
  fixedAssetYearFigures,
} from "@etax/shared";
import { useMemo } from "react";
import { Badge, Card, Col, Icon, Row, Text } from "@components/atoms";
import { FixedAssetImageRecord, FixedAssetRecord } from "@types";
import { formatYen } from "@utils/format";
import styles from "./FixedAssetList.css";

export interface FixedAssetListProps {
  assets: FixedAssetRecord[];
  year: number;
  selectedId: number | null;
  images: Record<number, FixedAssetImageRecord[]>;
  onSelect: (assetId: number) => void;
}

/** 資産カードの一覧。サムネイル・償却の進み具合・当年の償却費を1枚に集約する。 */
export const FixedAssetList = ({
  assets,
  year,
  selectedId,
  images,
  onSelect,
}: FixedAssetListProps) => {
  const computedAssets = useMemo(
    () =>
      assets.map((asset) => {
        const disposedYear = disposedYearOf(asset);
        const figures = fixedAssetYearFigures(asset, year);
        return {
          asset,
          disposedYear,
          figures,
          progress: Math.round(figures.progress * 100),
        };
      }),
    [assets, year],
  );
  return (
    <div className={styles.assetGrid}>
      {computedAssets.map(({ asset, disposedYear, figures, progress }) => {
        const firstImage = images[asset.id]?.[0];
        return (
          <Card
            key={asset.id}
            className={clsx(styles.assetCard, asset.id === selectedId && styles.assetCardSelected)}
            role="button"
            tabIndex={0}
            aria-pressed={asset.id === selectedId}
            onClick={() => onSelect(asset.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(asset.id);
              }
            }}
          >
            <Col gap="sm">
              <Row gap="md" align="start">
                {firstImage ? (
                  <img
                    className={styles.thumb}
                    src={firstImage.url}
                    alt=""
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <Row
                    gap="none"
                    align="center"
                    justify="center"
                    className={styles.thumbPlaceholder}
                  >
                    <Icon name="building" size={26} />
                  </Row>
                )}
                <Col gap="sm">
                  <Text variant="sectionTitle">{asset.name}</Text>
                  <Row gap="sm" wrap="always">
                    <Badge>{fixedAssetIncomeTypeLabel(asset.income_type)}</Badge>
                    <Badge>{depreciationMethodLabels[asset.method].short}</Badge>
                    {disposedYear !== null ? (
                      <Badge>除却済み（{asset.disposed_date}）</Badge>
                    ) : null}
                  </Row>
                </Col>
              </Row>
              <Row justify="spaceBetween">
                <Text variant="muted">取得価額</Text>
                <Text variant="body">{formatYen(asset.cost)}</Text>
              </Row>
              <Row justify="spaceBetween">
                <Text variant="muted">{year}年の償却費 / 年末残高</Text>
                <Text variant="body">
                  {formatYen(figures.deductible)} / {formatYen(figures.bookValue)}
                </Text>
              </Row>
              <div className={styles.miniProgressTrack}>
                <div className={styles.miniProgressFill} style={{ width: `${progress}%` }} />
              </div>
              <Row justify="spaceBetween">
                <Text variant="caption">
                  {asset.acquisition_date} 取得・耐用年数{asset.useful_life_years}年
                </Text>
                <Text variant="caption">償却 {progress}%</Text>
              </Row>
            </Col>
          </Card>
        );
      })}
    </div>
  );
};
