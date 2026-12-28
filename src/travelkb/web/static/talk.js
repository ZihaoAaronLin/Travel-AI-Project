// 和后台说话。不管出了什么事，抛出来的都是一句给人看的话。tests/workflow/test_page_talk.py 单独拿出来测。

const LOST = {
  here: '连不上后台：终端里的程序可能已经关了',
  away: '网站没答上来，看看网络，过一会儿再试',
};

// body：要交的东西，没有就只是问一声；online：是不是放在网上的那一份
export async function talk(path, body, online) {
  const lost = new Error(online ? LOST.away : LOST.here);
  const post = {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)};
  let answer;
  let fine;
  try {
    const response = await fetch(path, body ? post : undefined);
    fine = response.ok;
    answer = await response.json(); // 等得太久，平台会塞回来一页英文，不是 JSON
  } catch {
    throw lost;
  }
  if (fine) return answer;
  throw answer.error ? new Error(answer.error) : lost;
}
