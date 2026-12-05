const home = json(http.get('http://localhost:8080/api/v1/timelines/home?limit=1', {
  headers: { Authorization: 'Bearer ' + BOB_TOKEN },
}).body);
output.newest = home[0].content.replace(/<[^>]+>/g, '').slice(0, 20);
