export function JsonLdScripts({
  idPrefix,
  schemas,
}: {
  idPrefix: string;
  schemas: Record<string, unknown>[];
}) {
  return (
    <>
      {schemas.map((schema, index) => (
        <script
          key={`${idPrefix}-${index}`}
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(schema).replace(/</g, '\\u003c'),
          }}
        />
      ))}
    </>
  );
}
