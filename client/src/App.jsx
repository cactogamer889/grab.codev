import { useState } from 'react';
import axios from 'axios';
import logoImage from './assets/logo.png';
import { 
  Search, 
  Github, 
  FileCode, 
  ExternalLink, 
  Loader2, 
  Book, 
  Code2, 
  FolderSearch,
  Star,
  Cpu,
  Filter,
  X,
  ChevronDown,
  Calendar,
  GitFork,
  Hash,
  CheckCircle2,
  Trophy,
  Zap,
  Building2
} from 'lucide-react';

function App() {
  const [query, setQuery] = useState('');
  const [searchType, setSearchType] = useState('code');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [error, setError] = useState(null);
  const [lastType, setLastType] = useState('code');
  const [showFilters, setShowFilters] = useState(false);

  // Filter States
  const [language, setLanguage] = useState('');
  const [minStars, setMinStars] = useState('');
  const [filename, setFilename] = useState('');
  const [extension, setExtension] = useState('');
  const [sort, setSort] = useState('');
  
  // New "Elite" Filters
  const [isFamous, setIsFamous] = useState(false);
  const [isOrg, setIsOrg] = useState(false);
  const [isActive, setIsActive] = useState(false);

  const languages = [
    'JavaScript', 'TypeScript', 'Python', 'Java', 'C++', 'Go', 'Rust', 'PHP', 'Ruby', 'Swift', 'Kotlin'
  ];

  const handleSearch = async (e) => {
    if (e) e.preventDefault();
    if (!query.trim()) return;

    setLoading(true);
    setError(null);
    try {
      const response = await axios.get(`/api/search`, {
        params: {
          q: query,
          type: searchType,
          language: language || undefined,
          stars: minStars || undefined,
          filename: filename || undefined,
          extension: extension || undefined,
          sort: sort || undefined,
          is_famous: isFamous,
          is_org: isOrg,
          is_active: isActive
        }
      });
      setResults(response.data.items);
      setTotalCount(response.data.total_count);
      setLastType(response.data.type);
    } catch (err) {
      setError(err.response?.data?.error || 'An error occurred while searching');
    } finally {
      setLoading(false);
    }
  };

  const clearFilters = () => {
    setLanguage('');
    setMinStars('');
    setFilename('');
    setExtension('');
    setSort('');
    setIsFamous(false);
    setIsOrg(false);
    setIsActive(false);
  };

  return (
    <div className="min-h-screen bg-[#0d1117] text-[#c9d1d9] selection:bg-blue-500/30">
      <div className="fixed inset-0 overflow-hidden pointer-events-none opacity-20">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-600 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-purple-600 rounded-full blur-[120px]" />
      </div>

      <header className="sticky top-0 z-50 border-b border-[#30363d] bg-[#161b22]/80 backdrop-blur-md py-4">
        <div className="container mx-auto px-4 flex flex-col md:flex-row items-center gap-6">
          <div className="flex items-center gap-3 group cursor-pointer shrink-0">
            <div className="bg-gradient-to-br from-blue-500 to-blue-700 p-2 rounded-lg shadow-lg group-hover:scale-110 transition-transform">
              <img src={logoImage} alt="Grab.Codev Logo" className="w-6 h-6 object-contain" />
            </div>
            <span className="text-2xl font-black tracking-tighter text-white uppercase">
              grab.code<span className="text-blue-500">v</span>
            </span>
          </div>

          <div className="flex-1 w-full max-w-4xl">
            <div className="flex flex-col gap-3">
              <form onSubmit={handleSearch} className="relative group">
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchType === 'code' ? "Search code, functions..." : "Search repositories..."}
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl py-3 pl-5 pr-28 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all text-lg"
                />
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-2">
                   <button 
                    type="button"
                    onClick={() => setShowFilters(!showFilters)}
                    className={`p-2 rounded-lg transition-all ${showFilters ? 'bg-blue-600 text-white shadow-[0_0_10px_rgba(37,99,235,0.5)]' : 'text-gray-500 hover:bg-[#30363d]'}`}
                  >
                    <Filter className="w-5 h-5" />
                  </button>
                  <button 
                    type="submit" 
                    disabled={loading}
                    className="p-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-white transition-all shadow-lg"
                  >
                    {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Search className="w-5 h-5" />}
                  </button>
                </div>
              </form>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex bg-[#161b22] p-1 rounded-lg border border-[#30363d]">
                  <button 
                    onClick={() => setSearchType('code')}
                    className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-xs font-bold transition-all ${searchType === 'code' ? 'bg-[#30363d] text-white shadow-sm' : 'text-gray-500 hover:text-gray-300'}`}
                  >
                    <Code2 className="w-4 h-4" /> CODE
                  </button>
                  <button 
                    onClick={() => setSearchType('repositories')}
                    className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-xs font-bold transition-all ${searchType === 'repositories' ? 'bg-[#30363d] text-white shadow-sm' : 'text-gray-500 hover:text-gray-300'}`}
                  >
                    <Book className="w-4 h-4" /> REPOS
                  </button>
                </div>

                <div className="h-4 w-[1px] bg-[#30363d] mx-2 hidden sm:block" />

                <div className="flex gap-2">
                   <button 
                    onClick={() => setIsFamous(!isFamous)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all border ${isFamous ? 'bg-yellow-500/10 border-yellow-500/50 text-yellow-500' : 'bg-[#161b22] border-[#30363d] text-gray-500 hover:border-gray-600'}`}
                   >
                     <Trophy className="w-3.5 h-3.5" /> POPULAR
                   </button>
                   <button 
                    onClick={() => setIsOrg(!isOrg)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all border ${isOrg ? 'bg-blue-500/10 border-blue-500/50 text-blue-400' : 'bg-[#161b22] border-[#30363d] text-gray-500 hover:border-gray-600'}`}
                   >
                     <CheckCircle2 className="w-3.5 h-3.5" /> OFFICIAL/ORG
                   </button>
                   <button 
                    onClick={() => setIsActive(!isActive)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all border ${isActive ? 'bg-green-500/10 border-green-500/50 text-green-400' : 'bg-[#161b22] border-[#30363d] text-gray-500 hover:border-gray-600'}`}
                   >
                     <Zap className="w-3.5 h-3.5" /> ACTIVE
                   </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Filters Panel */}
        {showFilters && (
          <div className="border-t border-[#30363d] mt-4 pt-4 pb-4 bg-[#0d1117]/80 backdrop-blur-xl animate-in slide-in-from-top-2 duration-200">
            <div className="container mx-auto px-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest flex items-center gap-2">
                  <Cpu className="w-3 h-3" /> Language
                </label>
                <select 
                  value={language} 
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full bg-[#161b22] border border-[#30363d] rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-blue-500/50 outline-none transition-all"
                >
                  <option value="">Any Language</option>
                  {languages.map(lang => <option key={lang} value={lang}>{lang}</option>)}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest flex items-center gap-2">
                  <Star className="w-3 h-3" /> Minimum Stars
                </label>
                <input 
                  type="number" 
                  value={minStars}
                  onChange={(e) => setMinStars(e.target.value)}
                  placeholder="e.g. 1000"
                  className="w-full bg-[#161b22] border border-[#30363d] rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-blue-500/50 outline-none transition-all"
                />
              </div>

              {searchType === 'code' ? (
                <>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest flex items-center gap-2">
                      <FileCode className="w-3 h-3" /> File Name
                    </label>
                    <input 
                      type="text" 
                      value={filename}
                      onChange={(e) => setFilename(e.target.value)}
                      placeholder="e.g. server.ts"
                      className="w-full bg-[#161b22] border border-[#30363d] rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-blue-500/50 outline-none transition-all"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest flex items-center gap-2">
                      <Hash className="w-3 h-3" /> Ext.
                    </label>
                    <input 
                      type="text" 
                      value={extension}
                      onChange={(e) => setExtension(e.target.value)}
                      placeholder="e.g. py"
                      className="w-full bg-[#161b22] border border-[#30363d] rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-blue-500/50 outline-none transition-all"
                    />
                  </div>
                </>
              ) : (
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest flex items-center gap-2">
                    <ChevronDown className="w-3 h-3" /> Sort Order
                  </label>
                  <select 
                    value={sort} 
                    onChange={(e) => setSort(e.target.value)}
                    className="w-full bg-[#161b22] border border-[#30363d] rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-blue-500/50 outline-none transition-all"
                  >
                    <option value="">Best Match</option>
                    <option value="stars">Most Stars</option>
                    <option value="forks">Most Forks</option>
                    <option value="updated">Recently Updated</option>
                  </select>
                </div>
              )}
              
              <div className="flex items-end">
                 <button 
                  onClick={clearFilters}
                  className="w-full bg-red-500/10 border border-red-500/20 text-red-500 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-red-500 hover:text-white transition-all"
                >
                  RESET FILTERS
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="container mx-auto px-4 py-8 relative">
        {error && (
          <div className="bg-red-900/10 border border-red-500/20 text-red-400 p-4 rounded-xl mb-8 flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
            <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
            {error}
          </div>
        )}

        {totalCount > 0 && !loading && (
          <div className="mb-6 flex items-center justify-between px-2">
            <h3 className="text-[10px] font-black text-gray-500 uppercase tracking-[0.2em] flex items-center gap-2">
              <div className="w-1.5 h-1.5 bg-blue-500 rounded-full shadow-[0_0_8px_rgba(59,130,246,0.8)]" />
              {totalCount.toLocaleString()} TOTAL RESULTS
            </h3>
          </div>
        )}

        <div className="grid gap-6">
          {results.map((item, index) => (
            <div 
              key={index} 
              className="group bg-[#161b22]/40 border border-[#30363d] rounded-2xl p-6 hover:border-blue-500/50 hover:bg-[#161b22]/80 transition-all duration-300 animate-in fade-in slide-in-from-bottom-4"
              style={{ animationDelay: `${index * 40}ms` }}
            >
              {lastType === 'code' ? (
                <>
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
                    <div className="flex items-start gap-4">
                      <div className="p-2.5 bg-blue-500/10 rounded-xl text-blue-400 shrink-0 border border-blue-500/10">
                        <FileCode className="w-5 h-5" />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-2">
                           <a 
                            href={item.html_url} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="text-white hover:text-blue-400 font-black text-lg transition-colors truncate tracking-tight"
                          >
                            {item.path.split('/').pop()}
                          </a>
                          {item.repository.owner?.type === 'Organization' && (
                             <CheckCircle2 className="w-4 h-4 text-blue-500 shrink-0" />
                          )}
                        </div>
                        <span className="text-[11px] text-gray-500 font-bold truncate tracking-tight mt-0.5">{item.path}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[#0d1117] rounded-lg border border-[#30363d] text-[10px] font-black text-yellow-500 uppercase">
                        <Star className="w-3.5 h-3.5 fill-yellow-500" />
                        {item.repository.stargazers_count?.toLocaleString()}
                      </div>
                      <a 
                        href={item.repository.html_url} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 text-[10px] font-black text-gray-400 hover:text-white bg-[#21262d] px-3 py-1.5 rounded-lg border border-[#30363d] transition-all uppercase tracking-tighter"
                      >
                        <Github className="w-4 h-4 text-white" />
                        {item.repository.full_name.split('/')[1]}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                  
                  {item.text_matches && item.text_matches.length > 0 && (
                    <div className="mt-4 space-y-3">
                      {item.text_matches.map((match, mIdx) => (
                        <div key={mIdx} className="relative overflow-hidden rounded-xl bg-[#0d1117] border border-[#30363d] group-hover:border-blue-500/20 transition-all">
                           <div className="absolute top-0 left-0 w-1 h-full bg-blue-500/40" />
                           <pre className="p-5 text-[13px] text-gray-300 overflow-x-auto font-mono leading-relaxed">
                            <code className="selection:bg-blue-500/40">{match.fragment}</code>
                          </pre>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
                  <div className="flex items-start gap-6">
                    <div className="relative shrink-0">
                      <div className="p-4 bg-purple-500/10 rounded-2xl text-purple-400 border border-purple-500/10">
                        <Book className="w-8 h-8" />
                      </div>
                      {item.owner?.type === 'Organization' && (
                        <div className="absolute -top-2 -right-2 bg-blue-600 text-white p-1 rounded-full border-2 border-[#0d1117] shadow-lg">
                           <CheckCircle2 className="w-3 h-3" />
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-3 mb-2">
                        <a 
                          href={item.html_url} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="text-white hover:text-blue-400 font-black text-2xl transition-colors tracking-tighter uppercase"
                        >
                          {item.full_name}
                        </a>
                        {item.stargazers_count > 10000 && (
                           <div className="px-2 py-1 bg-yellow-500/10 border border-yellow-500/30 rounded text-[9px] font-black text-yellow-500 uppercase tracking-widest flex items-center gap-1">
                             <Trophy className="w-3 h-3" /> Popular
                           </div>
                        )}
                      </div>
                      <p className="text-gray-400 text-sm mt-2 max-w-3xl line-clamp-2 leading-relaxed font-semibold">
                        {item.description || "Open source project dedicated to innovation and community collaboration."}
                      </p>
                      <div className="flex flex-wrap items-center gap-6 mt-6">
                        {item.language && (
                          <div className="flex items-center gap-2 px-3 py-1 bg-blue-500/5 rounded-full border border-blue-500/10">
                            <div className="w-2 h-2 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.6)]" />
                            <span className="text-[11px] font-black text-blue-400 uppercase tracking-tighter">{item.language}</span>
                          </div>
                        )}
                        <div className="flex items-center gap-1.5 text-[11px] font-black text-yellow-500 uppercase tracking-tighter">
                          <Star className="w-4 h-4 fill-yellow-500" />
                          {item.stargazers_count.toLocaleString()}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] font-black text-gray-400 uppercase tracking-tighter">
                          <GitFork className="w-4 h-4" />
                          {item.forks_count.toLocaleString()}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] font-black text-gray-500 uppercase tracking-tighter">
                          <Calendar className="w-4 h-4" />
                          {new Date(item.updated_at).toLocaleDateString()}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0">
                    <a 
                      href={item.html_url} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-3 px-10 py-4 bg-white text-black font-black rounded-2xl hover:bg-blue-600 hover:text-white hover:scale-105 active:scale-95 transition-all text-[11px] uppercase tracking-[0.15em] shadow-2xl"
                    >
                      EXPLORE REPO <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              )}
            </div>
          ))}

          {!loading && results.length === 0 && query && !error && (
            <div className="text-center py-40 animate-in fade-in zoom-in-95">
              <div className="inline-flex p-8 bg-[#161b22] rounded-[40px] border border-[#30363d] mb-8 shadow-[0_0_50px_rgba(0,0,0,0.5)]">
                <FolderSearch className="w-16 h-16 text-gray-600" />
              </div>
              <h2 className="text-4xl font-black text-white mb-4 tracking-tighter uppercase">No Results Found</h2>
              <p className="text-gray-500 max-w-sm mx-auto font-bold text-lg">
                Try adjusting your filters or using a broader search term.
              </p>
            </div>
          )}
          
          {!loading && !query && (
            <div className="text-center py-40">
              <div className="inline-flex mb-12 relative">
                 <div className="absolute inset-0 bg-blue-500 blur-[100px] opacity-30 animate-pulse" />
                  <div className="p-8 bg-gradient-to-br from-blue-600 to-blue-900 rounded-[40px] shadow-2xl relative rotate-6 hover:rotate-0 transition-all duration-700 cursor-crosshair">
                    <img src={logoImage} alt="Grab.Codev Logo" className="w-20 h-20 object-contain" />
                  </div>
              </div>
              <h2 className="text-6xl md:text-8xl font-black text-white mb-8 tracking-[ -0.05em] uppercase leading-[0.9]">
                GRAB THE <br/> <span className="text-blue-500">NEXT GEN</span> CODE
              </h2>
              <p className="text-gray-400 text-xl md:text-2xl max-w-2xl mx-auto leading-relaxed font-bold tracking-tight">
                Pinpoint high-quality code from the most famous and official repositories in the world.
              </p>
              
              <div className="flex flex-wrap justify-center gap-8 mt-20">
                 <div className="flex flex-col items-center gap-3 opacity-50 hover:opacity-100 transition-all">
                    <Trophy className="w-8 h-8 text-yellow-500" />
                    <span className="text-[10px] font-black text-gray-500 uppercase tracking-[0.3em]">Famous Only</span>
                 </div>
                 <div className="flex flex-col items-center gap-3 opacity-50 hover:opacity-100 transition-all">
                    <CheckCircle2 className="w-8 h-8 text-blue-500" />
                    <span className="text-[10px] font-black text-gray-500 uppercase tracking-[0.3em]">Verified Orgs</span>
                 </div>
                 <div className="flex flex-col items-center gap-3 opacity-50 hover:opacity-100 transition-all">
                    <Zap className="w-8 h-8 text-green-500" />
                    <span className="text-[10px] font-black text-gray-500 uppercase tracking-[0.3em]">Fresh Code</span>
                 </div>
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="border-t border-[#30363d] bg-[#0d1117] py-16 mt-32">
        <div className="container mx-auto px-4">
           <div className="flex flex-col md:flex-row justify-between items-center gap-10">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/20">
                    <img src={logoImage} alt="Grab.Codev Logo" className="w-6 h-6 object-contain" />
                </div>
                <span className="font-black text-xl tracking-tighter text-white uppercase">grab.code<span className="text-blue-500">v</span></span>
              </div>
              <div className="flex flex-col items-center md:items-end gap-2">
                <span className="text-[10px] font-black text-gray-600 tracking-[0.4em] uppercase">
                    GitHub Intelligence Engine &bull; v1.2.0
                </span>
                <span className="text-[9px] font-bold text-gray-700 uppercase">
                    Built for the open source revolution
                </span>
              </div>
           </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
