import SuccessNotice from "../components/ui/SuccessNotice";
import { useLocation, useNavigate, useOutletContext } from "react-router-dom";

import { useCallback, useEffect, useState } from "react";
import GroupsHeader from "../components/groups/GroupsHeader";
import GroupBrowser from "../components/groups/GroupBrowser";
import CreateGroupModal from "../components/groups/CreateGroupModal";

export default function Groups() {
  const [showForm, setShowForm] = useState(false);
  const [revision, setRevision] = useState(0);

  const location = useLocation();
  const navigate = useNavigate();
  const { refreshSidebarGroups } = useOutletContext() ?? {};
  const [notice, setNotice] = useState(location.state?.notice || "");
  const dismissNotice = useCallback(() => setNotice(""), []);

  useEffect(() => {
    const { notice: navigationNotice, ...state } = location.state || {};
    if (!navigationNotice) return;

    const { pathname, search, hash } = location;
    navigate({ pathname, search, hash }, { replace: true, state });
  }, [location, navigate]);

  function handleChanged(message) {
    setNotice(message);
    setRevision((value) => value + 1);
    refreshSidebarGroups?.();
  }

  return (
    <div className="space-y-6">
      <GroupsHeader onCreate={() => setShowForm(true)} />
      {notice && (
        <SuccessNotice
          key={`notice-${revision}`}
          message={notice}
          onDismiss={dismissNotice}
        />
      )}
      <GroupBrowser
        key={revision}
        initialScope={location.state?.view}
        onCreate={() => setShowForm(true)}
        onChanged={handleChanged}
      />
      <CreateGroupModal
        open={showForm}
        onClose={() => setShowForm(false)}
        onCreated={() => {
          setRevision((value) => value + 1);
          refreshSidebarGroups?.();
        }}
      />
    </div>
  );
}
