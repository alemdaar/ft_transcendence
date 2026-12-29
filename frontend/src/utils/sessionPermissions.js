export function sessionPermissions(request, userId) {
  const validId = Number.isSafeInteger(Number(userId)) && Number(userId) > 0;
  const asker = validId && Number(request.asker_id) === Number(userId);
  const helper = validId && Number(request.helper_id) === Number(userId);
  const participant = asker || helper;
  const claimed = request.status === "claimed";
  const pending = request.status === "pending";
  const onsite = request.mode === "insite";
  const role = asker ? "asker" : helper ? "helper" : null;
  const onWay = Boolean(role && request.meetup?.[role + "_on_way"]);
  const arrived = Boolean(role && request.meetup?.[role + "_arrived"]);
  return {
    role,
    participant,
    onWay,
    arrived,
    canAccept: asker && pending && onsite,
    canTravel: participant && claimed && onsite && Boolean(request.meetup),
    canComplete: asker && claimed && (!onsite || Boolean(request.meetup?.asker_arrived && request.meetup?.helper_arrived)),
    canLeave: (asker && (pending || claimed)) || (helper && claimed),
    canChat: participant && claimed && request.mode === "online",
    waitingForAcceptance: helper && pending && onsite,
  };
}
