// A stand-in for a postgres.js client in route tests. It records every statement
// that is awaited and answers with the rows set up for it.
//
//   const database = fakeSql();
//   database.on("FROM public.profile", [{ role: 4 }]);
//   database.on("UPDATE", new Error("boom"));
//
// A fragment placed inside another statement is written into that statement's
// text, as the real driver does, and is not run on its own.

const isTemplate = (value) => Array.isArray(value) && Array.isArray(value.raw);

function render(strings, values, found) {
  return strings.reduce((text, part, i) => {
    if (i === 0) {
      return part;
    }
    const value = values[i - 1];
    if (value?.isFragment) {
      return text + render(value.strings, value.values, found) + part;
    }
    found.push(value);
    return `${text}?${part}`;
  }, "");
}

function normalize(text) {
  return text.replace(/\s+/g, " ").trim();
}

export function fakeSql() {
  const answers = [];
  const database = {
    queries: [],
    isClosed: false,
    // The latest answer for a matching statement wins.
    on(match, answer) {
      answers.unshift({ match, answer });
    },
  };

  async function run(strings, values) {
    const found = [];
    const query = { text: normalize(render(strings, values, found)) };
    query.values = found;
    database.queries.push(query);
    const hit = answers.find(({ match }) => query.text.includes(match));
    const answer =
      typeof hit?.answer === "function" ? hit.answer(found) : hit?.answer;
    if (answer instanceof Error) {
      throw answer;
    }
    return answer ?? [];
  }

  function sql(first, ...rest) {
    if (!isTemplate(first)) {
      return { helper: [first, ...rest] };
    }
    return {
      isFragment: true,
      strings: first,
      values: rest,
      then: (resolve, reject) => run(first, rest).then(resolve, reject),
    };
  }
  sql.json = (value) => ({ json: value });
  sql.begin = (work) => work(sql);
  sql.end = async () => {
    database.isClosed = true;
  };

  database.sql = sql;
  return database;
}
