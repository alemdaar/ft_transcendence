export function sortStudyRequests(requests, sort) {
  const direction = sort === "oldest" ? 1 : -1;
  const hasDates = requests.every(request => Number.isFinite(Date.parse(request.created_at)));

  return [...requests].sort((first, second) => {
    const age = hasDates ? Date.parse(first.created_at) - Date.parse(second.created_at) : 0;
    return direction * (age || Number(first.id) - Number(second.id));
  });
}
