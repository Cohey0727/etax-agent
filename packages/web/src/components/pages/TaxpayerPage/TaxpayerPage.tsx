import { ViewPageProps } from "@types";
import { TaxpayerWorkspace } from "./TaxpayerWorkspace";

export const TaxpayerPage = ({ year }: ViewPageProps) => {
  return <TaxpayerWorkspace key={year} year={year} />;
};
