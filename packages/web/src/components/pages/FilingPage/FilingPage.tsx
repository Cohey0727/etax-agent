import { ViewPageProps } from "@types";
import { FilingWorkspace } from "./FilingWorkspace";

export const FilingPage = ({
  transactions,
  year,
  onNavigate,
  filingTab,
  onFilingTabChange,
  capabilities,
}: ViewPageProps) => {
  return (
    <FilingWorkspace
      key={year}
      transactions={transactions}
      year={year}
      onNavigate={onNavigate}
      tab={filingTab ?? "overview"}
      onTabChange={onFilingTabChange ?? (() => {})}
      etaxLinkageDisabled={capabilities !== undefined && !capabilities.etax_linkage}
    />
  );
};
