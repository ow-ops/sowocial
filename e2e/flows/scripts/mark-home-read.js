// Marks bob's home read up to its newest post, or its oldest with READ: oldest.
const home = json(http.get('http://localhost:8080/api/v1/timelines/home?limit=40', {
  headers: { Authorization: 'Bearer ' + BOB_TOKEN },
}).body);
http.post('http://localhost:8080/api/v1/markers', {
  headers: { Authorization: 'Bearer ' + BOB_TOKEN, 'Content-Type': 'application/json' },
  body: JSON.stringify({ home: { last_read_id: (READ === 'oldest' ? home[home.length - 1] : home[0]).id } }),
});
