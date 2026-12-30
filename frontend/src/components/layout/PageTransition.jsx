import { useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

export default function PageTransition({ children }) {
  const { pathname, hash } = useLocation();
  const previousPath = useRef(pathname);
  const navigation = useNavigationType();
  useLayoutEffect(() => {
    if (previousPath.current !== pathname && navigation !== "POP" && !hash) window.scrollTo(0, 0);
    previousPath.current = pathname;
  }, [pathname, hash, navigation]);
  return <div key={pathname} className="page-enter min-w-0">{children}</div>;
}
