// Label and value rows. `facts` is [[label, value]].
function FactList({ facts }) {
  return (
    <dl className="text-sm">
      {facts.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 border-b border-border py-2">
          <dt className="text-text-muted">{label}</dt>
          <dd className="break-words text-white">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default FactList;
