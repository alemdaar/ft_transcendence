import { useState } from "react";
import { sortStudyRequests } from "../utils/studyRequestOrder.js";

const pageSize = 6;

export default function useStudyRequestPagination(requests, sort) {
  const [page, setPage] = useState(1);
  const totalPages = Math.ceil(requests.length / pageSize);
  const currentPage = Math.min(page, Math.max(1, totalPages));
  const start = (currentPage - 1) * pageSize;

  return {
    page: currentPage,
    totalPages,
    setPage,
    pageRequests: sortStudyRequests(requests, sort).slice(start, start + pageSize),
  };
}
