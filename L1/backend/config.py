from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    deepseek_api_key: str = ""
    database_url: str = "sqlite+aiosqlite:///./chat.db"
    jwt_secret: str = "dev-secret-please-change-in-production"
    jwt_expire_hours: int = 168

    model_config = {"env_file": ".env", "extra": "ignore"}


settings = Settings()
