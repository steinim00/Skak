import { IconAlertTriangle } from "./Icons";

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="error-banner">
      <IconAlertTriangle width={15} height={15} />
      <span>{message}</span>
    </div>
  );
}
