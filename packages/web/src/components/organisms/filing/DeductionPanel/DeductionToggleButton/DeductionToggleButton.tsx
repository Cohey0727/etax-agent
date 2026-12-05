import { Button } from "@components/atoms";

export interface DeductionToggleButtonProps {
  label: string;
  active: boolean;
  onClick: () => void;
}

/** 該当の有無を切り替えるボタン（該当中は ✓ を付ける）。 */
export const DeductionToggleButton = ({ label, active, onClick }: DeductionToggleButtonProps) => (
  <Button
    appearance={active ? "filled" : "plain"}
    tone={active ? "accent" : "muted"}
    shape="pill"
    size="sm"
    onClick={onClick}
  >
    {label}
    {active ? " ✓" : ""}
  </Button>
);
