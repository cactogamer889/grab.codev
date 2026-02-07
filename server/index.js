const express = require('express');
const { Octokit } = require("@octokit/rest");
const cors = require('cors');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

const octokit = new Octokit({
    auth: process.env.GITHUB_TOKEN || undefined
});

app.get('/api/search', async (req, res) => {
    const { 
        q, 
        type = 'code', 
        page = 1, 
        per_page = 30,
        language,
        stars,
        filename,
        extension,
        sort,
        order = 'desc',
        is_famous,
        is_org,
        is_active
    } = req.query;

    if (!q) {
        return res.status(400).json({ error: 'Query parameter q is required' });
    }

    try {
        let fullQuery = q;
        
        // Add qualifiers to the query string
        if (language) fullQuery += ` language:${language}`;
        if (filename) fullQuery += ` filename:${filename}`;
        if (extension) fullQuery += ` extension:${extension}`;
        
        // Famous filter (High stars)
        if (is_famous === 'true') {
            fullQuery += ` stars:>=5000`;
        } else if (stars) {
            fullQuery += ` stars:>=${stars}`;
        }

        // Verified/Org filter
        if (is_org === 'true') {
            fullQuery += ` user-type:org`;
        }

        // Recently Active filter
        if (is_active === 'true') {
            const sixMonthsAgo = new Date();
            sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
            const dateStr = sixMonthsAgo.toISOString().split('T')[0];
            fullQuery += ` pushed:>=${dateStr}`;
        }

        let response;
        if (type === 'repositories') {
            response = await octokit.rest.search.repos({
                q: fullQuery,
                sort: sort || undefined,
                order,
                per_page,
                page,
            });
            return res.json({
                total_count: response.data.total_count,
                type: 'repositories',
                items: response.data.items.map(item => ({
                    id: item.id,
                    full_name: item.full_name,
                    description: item.description,
                    html_url: item.html_url,
                    stargazers_count: item.stargazers_count,
                    language: item.language,
                    updated_at: item.updated_at,
                    forks_count: item.forks_count,
                    owner: {
                        type: item.owner.type,
                        avatar_url: item.owner.avatar_url
                    }
                }))
            });
        } else {
            response = await octokit.rest.search.code({
                q: fullQuery,
                sort: sort === 'indexed' ? 'indexed' : undefined,
                order,
                per_page,
                page,
                headers: {
                    accept: "application/vnd.github.v3.text-match+json",
                },
            });
            return res.json({
                total_count: response.data.total_count,
                type: 'code',
                items: response.data.items.map(item => ({
                    name: item.name,
                    path: item.path,
                    repository: {
                        full_name: item.repository.full_name,
                        html_url: item.repository.html_url,
                        stargazers_count: item.repository.stargazers_count,
                        owner: {
                            type: item.repository.owner.type
                        }
                    },
                    html_url: item.html_url,
                    text_matches: item.text_matches?.map(match => ({
                        fragment: match.fragment,
                        matches: match.matches
                    }))
                }))
            });
        }
    } catch (error) {
        console.error('GitHub Search Error:', error);
        res.status(error.status || 500).json({ 
            error: error.message,
            documentation_url: error.documentation_url
        });
    }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
