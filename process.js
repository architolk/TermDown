import fs from "fs";
import path from "path";
import matter from "gray-matter";
import { DataFactory, Writer } from "n3";
import yaml from "js-yaml";

const { namedNode, literal, quad } = DataFactory;

const CONCEPT_BASE = "https://example.org/concept/";
const SKOS = "http://www.w3.org/2004/02/skos/core#";
const SKOS_PREFLABEL = namedNode(SKOS+"prefLabel");
const RDF = "http://www.w3.org/1999/02/22-rdf-syntax-ns#";

const CONCEPT_DIR = process.argv[2];
var MAPPING_FILE = process.argv[3];

if (!CONCEPT_DIR) {
  console.error(
    "Usage: node process.js <concept-directory>"
  );
  process.exit(1);
}

if (!MAPPING_FILE) {
  MAPPING_FILE = "mapping.yaml";
}

const CONFIG = yaml.load(
  fs.readFileSync(MAPPING_FILE, "utf8")
);

const writer = new Writer({
  prefixes: {
    skos: SKOS,
    rdf: RDF,
    ex: CONCEPT_BASE
  }
});

function expandCurie(curie) {

  const [prefix, local] = curie.split(":");

  const namespace =
    CONFIG.prefixes[prefix];

  if (!namespace) {
    throw new Error(
      `Unknown prefix: ${prefix}`
    );
  }

  return namespace + local;
}

function conceptUri(id) {
  return namedNode(CONCEPT_BASE + id);
}

function addLiteralProperty(subject, predicate, values) {

  if (!values) {
    return;
  }

  //
  // prefLabel: Legal effect
  //
  if (typeof values === "string") {

    writer.addQuad(
      subject,
      predicate,
      literal(values, CONFIG.default_language)
    );

    return;
  }

  //
  // altLabel:
  //   - term1
  //   - term2
  //
  if (Array.isArray(values)) {

    for (const value of values) {

      writer.addQuad(
        subject,
        predicate,
        literal(value, CONFIG.default_language)
      );
    }

    return;
  }

  //
  // prefLabel:
  //   en: Legal effect
  //   nl: Rechtsgevolg
  //
  for (const [lang, value] of Object.entries(values)) {

    if (Array.isArray(value)) {

      for (const item of value) {

        writer.addQuad(
          subject,
          predicate,
          literal(item, lang)
        );
      }

    } else {

      writer.addQuad(
        subject,
        predicate,
        literal(value, lang)
      );
    }
  }
}

function parseBody(prefLabel, body) {

  //console.log(">" + prefLabel);

  const headingPattern1 = /^#{1,6}\s+(.+?)\s*$/;
  const headingPattern2 = /^\*\*(.+?):\*\*(.*)$/;

  const lines = body.split(/\r?\n/);

  const sections = [];

  let current = null;

  for (const line of lines) {

    var match = line.match(headingPattern1);
    if (!match) {
      match = line.match(headingPattern2);
    }

    //
    // New section?
    //
    if (match) {

      if (current) {
        sections.push(current);
      }

      let heading = match[1].trim();
      let language = null;

      //
      // Definition (en)
      // Scope Note (nl)
      //
      const langMatch =
        heading.match(/^(.*?)\s*\(([a-zA-Z-]+)\)\s*$/);

      if (langMatch) {
        heading = langMatch[1].trim();

        language =
          langMatch[2]
            .split("-")
            .map((part, index) =>
              index === 0
                ? part.toLowerCase()
                : part.toUpperCase()
            )
            .join("-");
      }

      current = {
        title: heading,
        language,
        content: []
      };
      if (!current.language) {
        current.language = CONFIG.default_language;
      }
      // If header is the prefLabel, consider the following the definition
      if (prefLabel) {
        if (current.title.toLowerCase()===prefLabel.toLowerCase()) {
          current.property="skos:definition";
          current.title=null;
        }
      }

      if (match[2]) {
        const leftover = match[2].trim();
        if (leftover) {
          current.content.push(leftover);
        }
      }

      continue;
    }

    if (current) {
      current.content.push(line);
    }
  }

  //
  // Last section
  //
  if (current) {
    sections.push(current);
  }

  //
  // No headings at all:
  // treat entire body as definition
  //
  if (sections.length === 0) {

    const content = body.trim();

    if (!content) {
      return [];
    }

    return [
      {
        property: "skos:definition",
        type: "literal",
        language: CONFIG.default_language,
        content
      }
    ];
  }

  //
  // Convert sections
  //
  return sections
    .map(section => {

    if (!section.title) {
      return {
        property: section.property,
        type: "literal",
        language: section.language,
        content: section.content
          .join("\n")
          .trim()
      }
    }

    const normalizedTitle =
      section.title
        .trim()
        .replace(/\s+/g, " ")
        .toLowerCase();

    const config =
      CONFIG.mappings[normalizedTitle];

    

      return {
        property: (config ? config.uri : null),
        type: (config ? config.type : null),
        language: section.language,
        content: section.content
          .join("\n")
          .trim()
      };

    })
    .filter(section =>
      section.property &&
      section.content
    );
}

for (const filename of fs.readdirSync(CONCEPT_DIR)) {

  if (!filename.endsWith(".md")) {
    continue;
  }

  const source = fs.readFileSync(
    path.join(CONCEPT_DIR, filename),
    "utf8"
  );

  const parsed = matter(source);

  const meta = parsed.data;
  const body = parsed.content.trim();

  var conceptid = meta.id;
  var conceptterm = meta.prefLabel;
  if (!conceptid) {
    conceptid = path.parse(filename).name;
  }

  const concept = conceptUri(conceptid);

  //
  // rdf:type skos:Concept
  //
  writer.addQuad(
    concept,
    namedNode(RDF + "type"),
    namedNode(SKOS + "Concept")
  );

  for (const [key, value] of
        Object.entries(meta)) {

    const config =
      CONFIG.mappings[
        key
          .trim()
          .toLowerCase()
      ];

    if (!config) {
      continue;
    }

    const predicate =
      namedNode(
        expandCurie(config.uri)
      );
    if (predicate.equals(SKOS_PREFLABEL)) {
      conceptterm = value;
    }

    switch (config.type) {

      case "literal":
      case "multi-literal":

        addLiteralProperty(
          concept,
          predicate,
          value
        );

        break;

      case "resource":

        for (const target of [].concat(value)) {

          writer.addQuad(
            concept,
            predicate,
            conceptUri(target)
          );
        }

        break;
    }
  }

  const bodySections = parseBody(conceptterm, body);

  for (const section of bodySections) {

    const predicate =
      namedNode(expandCurie(section.property));

    switch (section.type) {
      case "literal":
      case "resource":

        const object = section.language
            ? literal(section.content, section.language)
            : literal(section.content);

        writer.addQuad(
            concept,
            predicate,
            object
        );

        break;
      
      case "multi-literal": {

        const lines = section.content.split(/\r?\n/);
        for (const line of lines) {
          const content = line.trim();
          if (content) {
            const object = section.language
                ? literal(content, section.language)
                : literal(content);

            writer.addQuad(
                concept,
                predicate,
                object
            );
          }
        }

      }
    }

  }

}

writer.end((error, result) => {

  if (error) {
    throw error;
  }

  fs.writeFileSync(
    path.join(CONCEPT_DIR,"vocabulary.ttl"),
    result,
    "utf8"
  );

  console.log("Generated vocabulary.ttl");
});
