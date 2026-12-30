import { useSearchParams } from "react-router-dom";
import { limitSearch, matchKeywords } from "../utils/search";

const defaultCampuses = ["Rabat", "Khouribga", "Ben guerir", "Tétouan"];

function normalizeCampus(value) {
  return (value || "").normalize("NFD").replace(/\p{M}/gu, "").trim().replace(/\s+/g, " ").toLowerCase();
}

export default function useStudyRequestFilters(requests) {
  const [params, setParams] = useSearchParams();
  const search = limitSearch(params.get("search")).trim();
  const matches = matchKeywords(search);
  const sort = params.get("sort") === "oldest" ? "oldest" : "";
  const requestedCampus = params.get("campus") || "";
  const campusNames = new Map();
  for (const value of [
    ...defaultCampuses,
    ...requests.map(request => request.campus),
  ]) {
    const name = normalizeCampus(value);
    if (name && name !== "med" && !campusNames.has(name)) campusNames.set(name, value.trim());
  }
  const campuses = [...campusNames.values()];
  const normalizedCampus = normalizeCampus(requestedCampus);
  const campus = campusNames.get(normalizedCampus) || "";
  const matchingRequests = requests.filter(request =>
    (!campus || normalizeCampus(request.campus) === normalizedCampus) &&
    matches(`${request.topic || ""} ${request.description || ""}`),
  );

  function changeFilter(name, value) {
    setParams(current => {
      const next = new URLSearchParams(current);
      if (value) next.set(name, value);
      else next.delete(name);
      return next;
    }, { replace: true });
  }

  function clearFilters(extra = []) {
    setParams(current => {
      const next = new URLSearchParams(current);
      for (const name of ["search", "campus", ...extra]) next.delete(name);
      return next;
    }, { replace: true });
  }

  return { params, search, campus, campuses, sort, matchingRequests, changeFilter, clearFilters };
}
