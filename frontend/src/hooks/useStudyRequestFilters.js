import { useSearchParams } from "react-router-dom";

const defaultCampuses = ["Rabat", "Khouribga", "Ben guerir"];

function normalizeCampus(value) {
  return (value || "").trim().replace(/\s+/g, " ").toLowerCase();
}

export default function useStudyRequestFilters(requests) {
  const [params, setParams] = useSearchParams();
  const search = params.get("search") || "";
  const query = search.trim().toLowerCase();
  const sort = params.get("sort") === "oldest" ? "oldest" : "";
  const requestedCampus = params.get("campus") || "";
  const campuses = [...new Set([
    ...defaultCampuses,
    ...requests.map(request => request.campus),
    requestedCampus,
  ].filter(value => {
    const name = normalizeCampus(value);
    return name && name !== "med";
  }))];
  const campus = campuses.includes(requestedCampus) ? requestedCampus : "";
  const normalizedCampus = normalizeCampus(campus);
  const matchingRequests = requests.filter(request =>
    (!campus || normalizeCampus(request.campus) === normalizedCampus) &&
    `${request.topic || ""} ${request.description || ""}`.toLowerCase().includes(query),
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
