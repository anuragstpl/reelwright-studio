//! The Discover catalog: an index of skills found in public GitHub repositories.
//!
//! Only names, short descriptions, licences and locations are bundled. The skill files
//! themselves stay in their repositories and are downloaded when the user installs one.
//! The index is produced by `tools/index_skills.py`.

use crate::Result;
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

static EMBEDDED: &str = include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../catalog/skills-catalog.json"));

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct CatalogSource {
    pub repo: String,
    pub url: String,
    #[serde(rename = "ref")]
    pub reference: String,
    pub commit: String,
    /// `official` (published by the tool's own team), `creator`, or `aggregator`.
    pub kind: String,
    pub license: String,
    pub skills_in_repo: usize,
    pub indexed: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct CatalogSkill {
    pub id: String,
    pub name: String,
    pub description: String,
    pub repo: String,
    pub path: String,
    #[serde(rename = "ref")]
    pub reference: String,
    /// `video`, `script`, `audio`, `image`, `design` or `social`.
    pub category: String,
    pub license: String,
    pub files: usize,
    pub runs_code: bool,
    pub needs: Vec<String>,
    pub featured: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Catalog {
    pub version: u32,
    pub generated: String,
    pub note: String,
    pub sources: Vec<CatalogSource>,
    pub skills: Vec<CatalogSkill>,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct CatalogQuery {
    #[serde(default)]
    pub text: String,
    #[serde(default)]
    pub category: Option<String>,
    /// Source kinds to include; empty = all.
    #[serde(default)]
    pub kinds: Vec<String>,
    #[serde(default)]
    pub repo: Option<String>,
    #[serde(default)]
    pub featured: bool,
    #[serde(default)]
    pub offset: usize,
    #[serde(default)]
    pub limit: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct CatalogPage {
    pub total: usize,
    pub items: Vec<CatalogSkill>,
}

impl Catalog {
    /// The catalog compiled into the app.
    pub fn bundled() -> Result<&'static Catalog> {
        static CELL: OnceLock<std::result::Result<Catalog, String>> = OnceLock::new();
        CELL.get_or_init(|| serde_json::from_str(EMBEDDED).map_err(|e| e.to_string()))
            .as_ref()
            .map_err(|e| crate::Error::msg(format!("bundled catalog is damaged: {e}")))
    }

    fn source_kind(&self, repo: &str) -> &str {
        self.sources.iter().find(|s| s.repo == repo).map(|s| s.kind.as_str()).unwrap_or("creator")
    }

    /// Filter and rank. Every word of the query must appear in the name, description or
    /// repository; name matches rank first, then featured skills, then catalog order.
    pub fn search(&self, q: &CatalogQuery) -> CatalogPage {
        let words: Vec<String> = q.text.to_lowercase().split_whitespace().map(str::to_string).collect();
        let mut hits: Vec<(i32, usize, &CatalogSkill)> = Vec::new();
        for (i, s) in self.skills.iter().enumerate() {
            if q.featured && !s.featured {
                continue;
            }
            if q.category.as_deref().is_some_and(|c| !c.is_empty() && c != s.category) {
                continue;
            }
            if q.repo.as_deref().is_some_and(|r| !r.is_empty() && r != s.repo) {
                continue;
            }
            if !q.kinds.is_empty() && !q.kinds.iter().any(|k| k == self.source_kind(&s.repo)) {
                continue;
            }
            let name = s.name.to_lowercase();
            let hay = format!("{} {} {}", name, s.description.to_lowercase(), s.repo.to_lowercase());
            if !words.iter().all(|w| hay.contains(w)) {
                continue;
            }
            let mut score = 0;
            score += words.iter().filter(|w| name.contains(w.as_str())).count() as i32 * 10;
            score += if s.featured { 5 } else { 0 };
            score += match self.source_kind(&s.repo) {
                "official" => 2,
                "creator" => 1,
                _ => 0,
            };
            hits.push((score, i, s));
        }
        hits.sort_by(|a, b| b.0.cmp(&a.0).then(a.1.cmp(&b.1)));
        let total = hits.len();
        let limit = if q.limit == 0 { 60 } else { q.limit.min(500) };
        let items = hits.into_iter().skip(q.offset).take(limit).map(|(_, _, s)| s.clone()).collect();
        CatalogPage { total, items }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bundled_catalog_loads_and_is_consistent() {
        let c = Catalog::bundled().unwrap();
        assert!(c.skills.len() > 300, "catalog looks truncated: {}", c.skills.len());
        assert!(c.sources.len() > 40);
        let mut ids = std::collections::HashSet::new();
        for s in &c.skills {
            assert!(ids.insert(&s.id), "duplicate id {}", s.id);
            assert!(!s.name.is_empty() && !s.description.is_empty());
            assert!(s.description.chars().count() <= 240);
            assert!(c.sources.iter().any(|src| src.repo == s.repo), "{} has no source entry", s.repo);
            assert!(crate::skills::github::RepoSpec::parse(&format!("{}/{}", s.repo, s.path)).is_ok(), "{}", s.id);
            assert!(["video", "script", "audio", "image", "design", "social"].contains(&s.category.as_str()));
        }
        assert_eq!(c.sources.iter().map(|s| s.indexed).sum::<usize>(), c.skills.len());
    }

    #[test]
    fn search_filters_and_ranks() {
        let c = Catalog::bundled().unwrap();
        let q = |text: &str| CatalogQuery { text: text.into(), ..Default::default() };

        let remotion = c.search(&q("remotion"));
        assert!(remotion.total >= 10);
        assert!(remotion.items[0].name.to_lowercase().contains("remotion"));

        let featured = c.search(&CatalogQuery { featured: true, limit: 500, ..Default::default() });
        assert!(featured.total >= 20 && featured.items.iter().all(|s| s.featured));

        let official_audio =
            c.search(&CatalogQuery { category: Some("audio".into()), kinds: vec!["official".into()], limit: 500, ..Default::default() });
        assert!(official_audio.total > 0);
        assert!(official_audio.items.iter().all(|s| s.category == "audio"));
        assert!(official_audio.items.iter().any(|s| s.repo == "elevenlabs/skills"));

        assert_eq!(c.search(&q("zzzz-no-such-skill")).total, 0);
        let page = c.search(&CatalogQuery { limit: 5, offset: 5, ..Default::default() });
        assert_eq!(page.items.len(), 5);
        assert_eq!(page.total, c.skills.len());
    }
}
