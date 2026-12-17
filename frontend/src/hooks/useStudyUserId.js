import useAuth from "./useAuth";
import { studyMockEnabled } from "../mocks/study-request/config";
import { studyUserId } from "../mocks/study-request/store";
import { studyTestTokenEnabled } from "../mocks/study-token/config";
import { getStudyTestUserId } from "../mocks/study-token/token";

export default function useStudyUserId() {
  const { user } = useAuth();
  if (studyMockEnabled) return studyUserId();
  if (studyTestTokenEnabled) return getStudyTestUserId();
  const id = Number(user?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
