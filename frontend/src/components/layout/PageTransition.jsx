import { useLocation } from "react-router-dom";

export default function PageTransition({ children }) {
  const { pathname } = useLocation();
  return <div key={pathname} className="page-enter min-w-0">{children}</div>;
}
