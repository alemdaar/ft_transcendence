import useAuth from "./useAuth";

export default function useStudyUserId() {
  const { user } = useAuth();
  const id = Number(user?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
